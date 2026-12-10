// The `operations` stage: one typed request method per operation (sync and async),
// with the optional `_with_headers` envelope variant.

import {
  type ApiModel,
  type DateType,
  isBinaryContentType,
  isMultipartBody,
  isUntypedMultipartBody,
  jsonSuccessSchema,
  type OperationModel,
  type ParamModel,
  sseResponse,
} from '@redocly/client-generator';
import type { PythonPrinter } from '@redocly/client-generator/printers/python';

import { envelopeHeaderSpecs } from './descriptor.ts';
import { methodArguments, naming } from './naming.ts';
import { pythonType } from './types.ts';

/** The encoded value of a query argument. */
export function queryValue(param: ParamModel, python: string): string {
  // httpx repeats the key for a list, which is `explode: true`. In OpenAPI, `explode`
  // defaults to true only for the `form` style.
  const style = param.style ?? 'form';
  return (param.explode ?? style === 'form')
    ? `encode(${python})`
    : `unexploded(encode(${python}), ${naming.string(style)})`;
}

export function writeMethod(
  printer: PythonPrinter,
  op: OperationModel,
  ident: string,
  errorMode: 'throw' | 'result',
  isAsync: boolean,
  dateType: DateType,
  model?: ApiModel,
  envelope = false
): void {
  // The method body's own names start with `_` and a letter (`_params`), which no
  // snake_case argument name does.
  const { pathArgs, queryArgs } = methodArguments(op);
  const positional = pathArgs.map(
    ({ param, python }) => `${python}: ${pythonType(param.schema, dateType)}`
  );
  const passThrough =
    isUntypedMultipartBody(op) ||
    (op.requestBody !== undefined && isBinaryContentType(op.requestBody.contentType));
  const bodyArg = op.requestBody
    ? [`body: ${passThrough ? 'Any' : pythonType(op.requestBody.schema, dateType)}`]
    : [];
  const kwargs = [
    ...queryArgs.map(({ param, python }) => {
      const annotation = pythonType(param.schema, dateType);
      const optional = annotation.startsWith('Optional[') ? annotation : `Optional[${annotation}]`;
      return `${python}: ${optional} = None`;
    }),
    'headers: Optional[Dict[str, str]] = None',
    'timeout: Optional[float] = None',
    'retry: Optional[Dict[str, Any]] = None',
    'idempotency_key: Any = None',
  ];
  const success = jsonSuccessSchema(op);
  const sse = sseResponse(op);
  const returns = envelope
    ? `Envelope[${success === undefined ? 'None' : pythonType(success, dateType)}]`
    : sse !== undefined
      ? `${isAsync ? 'AsyncIterator' : 'Iterator'}[ServerSentEvent]`
      : errorMode === 'result'
        ? `Result[${success === undefined ? 'None' : pythonType(success, dateType)}, Any]`
        : success === undefined
          ? 'None'
          : pythonType(success, dateType);
  // Streaming methods are plain defs returning an (async) iterator — an `async def`
  // would force awaiting the call before iterating it.
  const prefix = isAsync && sse === undefined ? 'async def' : 'def';
  const awaitKw = isAsync ? 'await ' : '';
  const sendFn = isAsync ? 'send_async' : 'send';
  const signature = ['self', ...positional, ...bodyArg, '*', ...kwargs].join(', ');
  const defName = envelope ? `${ident}_with_headers` : ident;
  printer.block(`${prefix} ${defName}(${signature}) -> ${returns}:`, () => {
    printer.doc(
      envelope
        ? `Like ${ident}(), returning an Envelope with the declared response headers.`
        : op.summary
    );
    printer.line(`_op = _OPERATIONS["${ident}"]`);
    printer.line(
      '_auth_headers, _auth_query = resolve_auth(_op.get("security") or [], self._auth)'
    );
    printer.line('_params: Dict[str, Any] = dict(_auth_query)');
    for (const { param, python } of queryArgs) {
      printer.block(`if ${python} is not None:`, () => {
        printer.line(`_params[${naming.string(param.name)}] = ${queryValue(param, python)}`);
      });
    }
    const pathDict = pathArgs
      .map(({ param, python }) => `${naming.string(param.name)}: ${python}`)
      .join(', ');
    printer.line(`_url = build_url(self._server_url, _op["path"], {${pathDict}})`);
    if (sse !== undefined) {
      const dataKind = sse.schema !== undefined && sse.schema.kind !== 'unknown' ? 'json' : 'text';
      printer.block('def _open(_extra_headers: Dict[str, str]) -> Any:', () => {
        printer.line(
          'return self._http.stream(_op["method"], with_query(_url, _params), ' +
            'headers={**_auth_headers, **(headers or {}), **_extra_headers}, timeout=timeout)'
        );
      });
      printer.line(`return ${isAsync ? 'aiter_sse' : 'iter_sse'}(_open, data_kind="${dataKind}")`);
      return;
    }
    if (isMultipartBody(op) && !isUntypedMultipartBody(op)) {
      printer.line('_form_data, _form_files = to_multipart(body)');
    }
    const bodyKw = op.requestBody
      ? isUntypedMultipartBody(op)
        ? ', **multipart_arguments(body)'
        : isMultipartBody(op)
          ? ', data=_form_data, files=_form_files'
          : isBinaryContentType(op.requestBody.contentType)
            ? `, content=body, content_type=${naming.string(op.requestBody.contentType)}`
            : ', json_body=encode(body)'
      : '';
    printer.line(
      `_response = ${awaitKw}${sendFn}(self._http, self._config, _op, _url, method=_op["method"], ` +
        `headers={**_auth_headers, **(headers or {})}, params=_params${bodyKw}, ` +
        'timeout=timeout, retry=retry, idempotency_key=idempotency_key)'
    );
    const successType = success === undefined ? undefined : pythonType(success, dateType);
    const decoded =
      successType === undefined
        ? 'None'
        : `cast(${successType}, decode(${successType}, _safe_json(_response)))`;
    if (envelope) {
      printer.block('if not _response.is_success:', () => {
        printer.line(
          'raise ApiError(_url, _response.status_code, _response.reason_phrase, _safe_json(_response))'
        );
      });
      printer.line(
        `return Envelope(data=${decoded}, headers=read_envelope_headers(_response, ${envelopeHeaderSpecs(op, model!)}), response=_response)`
      );
    } else if (errorMode === 'result') {
      printer.block('if not _response.is_success:', () => {
        printer.line('return Result(data=None, error=_safe_json(_response), response=_response)');
      });
      printer.line(`return Result(data=${decoded}, error=None, response=_response)`);
    } else {
      printer.block('if not _response.is_success:', () => {
        printer.line(
          'raise ApiError(_url, _response.status_code, _response.reason_phrase, _safe_json(_response))'
        );
      });
      printer.line(success === undefined ? 'return None' : `return ${decoded}`);
    }
  });
  printer.blank();
}
