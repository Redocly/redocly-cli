// Ejected from @redocly/client-generator@0.10.11 — the built-in "php" generator.
// This file is yours: edit freely; the generated client stays machine-owned and is
// rebuilt by `redocly generate-client`. Newer generator versions merge in with
// `redocly eject-generator php --update`.
// The `operations` stage: one typed request method per operation, plus the
// argument planning and request prologue it shares with the pagination wrappers.

import {
  type ApiModel,
  type DateType,
  isBinaryContentType,
  isMultipartBody,
  isUntypedMultipartBody,
  jsonSuccessSchema,
  type OperationModel,
  sseResponse,
  uniqueIdentifiers,
  getOperationId,
} from '@redocly/client-generator';
import type { PhpPrinter } from '@redocly/client-generator/printers/php';

import { envelopeHeaderSpecs, phpSecurityArg } from './descriptor.ts';
import { hydration, serialization } from './models.ts';
import { PHP, phpString } from './naming.ts';
import { phpElementType, phpNullable, phpType } from './types.ts';

const MUTATING = new Set(['post', 'put', 'patch']);

type MethodArgs = {
  /** `value` is the expression to send: an enum sends its value, a date object formats itself, everything else is the variable. */
  pathArgs: Array<{ php: string; wire: string; type: string; value: string }>;
  queryArgs: Array<{ php: string; wire: string; type: string; value: string }>;
  signature: string[];
};

/**
 * The argument names a request method declares beside its parameters. A parameter named
 * after one of them takes a suffixed variable instead, so the slot keeps its meaning.
 */
const SIGNATURE_ARG_SLOTS = ['body', 'headers', 'idempotencyKey'];

/** Whether the body is `mixed` and the runtime sorts out what it got (`multipartBody` / `binaryBody`). */
function passesThrough(op: OperationModel): boolean {
  return (
    isUntypedMultipartBody(op) ||
    (op.requestBody !== undefined && isBinaryContentType(op.requestBody.contentType))
  );
}

export function methodArgs(
  op: OperationModel,
  model: ApiModel,
  includeBody: boolean,
  dateType: DateType
): MethodArgs {
  // Each parameter is its own argument, so path and query names share one namespace with
  // the slots this signature declares itself (`$body`, `$headers`, `$idempotencyKey`).
  // A repeat moves aside (`$id`, `$id2`): PHP rejects a redefined parameter outright, and
  // a description may legally use one name in two locations. The method body's own
  // variables start with `_` and a letter (`$_query`), which no camelCase name does.
  const names = uniqueIdentifiers(
    [...op.pathParams, ...op.queryParams].map((param) => param.name),
    { style: 'camel', reserved: PHP, taken: SIGNATURE_ARG_SLOTS }
  );
  const pathArgs = op.pathParams.map((param, index) => {
    const php = names[index];
    return {
      php,
      wire: param.name,
      type: phpType(param.schema, model, dateType),
      value: serialization(param.schema, `${'$'}${php}`, model, dateType) ?? `${'$'}${php}`,
    };
  });
  const queryArgs = op.queryParams.map((param, index) => {
    const php = names[op.pathParams.length + index];
    return {
      php,
      wire: param.name,
      type: phpType(param.schema, model, dateType),
      value: serialization(param.schema, `${'$'}${php}`, model, dateType) ?? `${'$'}${php}`,
    };
  });
  const signature = [
    ...pathArgs.map(({ php, type }) => `${type} ${'$'}${php}`),
    ...(includeBody && op.requestBody
      ? [
          `${passesThrough(op) ? 'mixed' : isMultipartBody(op) ? 'array' : phpType(op.requestBody.schema, model, dateType)} ${'$'}body`,
        ]
      : []),
    ...queryArgs.map(({ php, type }) => {
      const nullable = phpNullable(type);
      return `${nullable} ${'$'}${php} = null`;
    }),
    '?array $headers = null',
    ...(includeBody && MUTATING.has(op.method.toLowerCase())
      ? ['?string $idempotencyKey = null']
      : []),
  ];
  return { pathArgs, queryArgs, signature };
}

/** The shared prologue: resolve auth, build query/url, merge headers. */
function writeRequestSetup(
  printer: PhpPrinter,
  op: OperationModel,
  model: ApiModel,
  args: MethodArgs
): void {
  printer.line(`$_op = self::OPERATIONS[${phpString(getOperationId(op))}];`);
  printer.line(
    `[$_authHeaders, $_query, $_cookies] = resolveAuth(${phpSecurityArg(op, model)}, $this->config->auth);`
  );
  for (const { php, wire, value } of args.queryArgs) {
    printer.block(
      `if (${'$'}${php} !== null) {`,
      () => {
        printer.line(`$_query[${phpString(wire)}] = ${value};`);
      },
      '}'
    );
  }
  const pathDict = args.pathArgs
    .map(({ wire, value }) => `${phpString(wire)} => ${value}`)
    .join(', ');
  printer.line(`$_url = buildUrl($this->config->serverUrl, $_op['path'], [${pathDict}]);`);
  printer.line('$_requestHeaders = array_merge($_authHeaders, $headers ?? []);');
  printer.block(
    'if ($_cookies !== []) {',
    () => {
      printer.line("$_requestHeaders['Cookie'] = implode('; ', $_cookies);");
    },
    '}'
  );
}

export function writePhpMethod(
  printer: PhpPrinter,
  op: OperationModel,
  ident: string,
  model: ApiModel,
  dateType: DateType,
  envelope = false
): void {
  const args = methodArgs(op, model, true, dateType);
  const sse = sseResponse(op);
  const success = jsonSuccessSchema(op);
  // Non-JSON success bodies (PDFs, images, octet streams) return the raw body string.
  const rawBody =
    sse === undefined &&
    success === undefined &&
    op.successResponses.some((response) => response.contentType !== '');
  const returnType = envelope
    ? 'Envelope'
    : sse !== undefined
      ? '\\Generator'
      : success !== undefined
        ? phpType(success, model, dateType)
        : rawBody
          ? 'string'
          : 'void';
  const name = envelope ? `${ident}WithHeaders` : ident;
  const element = envelope ? undefined : phpElementType(success, model, dateType);
  printer.doc(
    name,
    envelope
      ? `Like ${ident}(), returning an Envelope with the declared response headers.`
      : (op.summary ?? `${op.method.toUpperCase()} ${op.path}`),
    element === undefined ? [] : [`@return ${element.includes('|') ? `(${element})` : element}[]`]
  );
  printer.line(`public function ${name}(${args.signature.join(', ')}): ${returnType}`);
  printer.block(
    '{',
    () => {
      writeRequestSetup(printer, op, model, args);
      if (sse !== undefined) {
        const jsonData = sse.schema !== undefined && sse.schema.kind !== 'unknown';
        printer.line('$_url = appendQuery($_url, $_query);');
        printer.block(
          '$_open = function (array $extraHeaders) use ($_url, $_requestHeaders): \\CurlHandle {',
          () => {
            printer.line('$handle = curl_init($_url);');
            printer.line('$lines = [];');
            printer.block(
              'foreach (array_merge($_requestHeaders, $extraHeaders) as $name => $value) {',
              () => {
                printer.line("$lines[] = $name . ': ' . $value;");
              },
              '}'
            );
            printer.line('curl_setopt($handle, CURLOPT_HTTPHEADER, $lines);');
            printer.line('return $handle;');
          },
          '};'
        );
        printer.line(`yield from iterSse($_open, ${jsonData ? 'true' : 'false'});`);
        return;
      }
      const request = [
        `'operationId' => $_op['id']`,
        `'method' => $_op['method']`,
        `'url' => $_url`,
        `'headers' => $_requestHeaders`,
        `'query' => $_query`,
      ];
      if (isUntypedMultipartBody(op)) {
        printer.line('[$_contentType, $_encoded] = multipartBody($body);');
        request.push(`'body' => $_encoded`, `'contentType' => $_contentType`);
      } else if (op.requestBody && passesThrough(op)) {
        request.push(
          `'body' => binaryBody($body)`,
          `'contentType' => ${phpString(op.requestBody.contentType)}`
        );
      } else if (op.requestBody && isMultipartBody(op)) {
        printer.line('[$_contentType, $_encoded] = toMultipart($body);');
        request.push(`'body' => $_encoded`, `'contentType' => $_contentType`);
      } else if (op.requestBody) {
        const wire = serialization(op.requestBody.schema, '$body', model, dateType) ?? '$body';
        printer.line(`$_payload = json_encode(${wire});`);
        request.push(
          `'body' => $_payload`,
          `'contentType' => ${phpString(op.requestBody.contentType)}`
        );
      }
      if (MUTATING.has(op.method.toLowerCase()) && op.requestBody) {
        request.push(`'idempotencyKey' => $idempotencyKey`);
      }
      printer.line(`$_response = send($this->config, [${request.join(', ')}]);`);
      printer.block(
        "if ($_response['status'] >= 400) {",
        () => {
          printer.line('throw apiErrorFrom($_response);');
        },
        '}'
      );
      const decoded = rawBody
        ? "$_response['body']"
        : ((success === undefined
            ? undefined
            : hydration(success, 'decodeJson($_response)', model, dateType)) ??
          'decodeJson($_response)');
      if (envelope) {
        printer.line(`$_data = ${decoded};`);
        printer.line(
          `return new Envelope(data: $_data, headers: readEnvelopeHeaders($_response, ${envelopeHeaderSpecs(op, model)}), status: $_response['status']);`
        );
        return;
      }
      if (rawBody) {
        printer.line("return $_response['body'];");
        return;
      }
      if (returnType === 'void') {
        printer.line('decodeJson($_response);');
        return;
      }
      printer.line(`return ${decoded};`);
    },
    '}'
  );
  printer.blank();
}
