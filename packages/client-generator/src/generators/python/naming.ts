// The `naming` stage: the shared printer/naming instance and the collision-free
// identifier derivations every other stage builds on.

import {
  type ApiModel,
  type OperationModel,
  type ParamModel,
  RESERVED_WORDS,
  uniqueIdentifiers,
} from '@redocly/client-generator';
import { PythonPrinter } from '@redocly/client-generator/printers/python';

export const PY = RESERVED_WORDS.python;

// Naming delegates to the printer — one implementation, used here and by any ejected copy.
export const naming = new PythonPrinter();

/** A named schema's Python class name. */
export function className(name: string): string {
  return naming.typeName(name);
}

/** A field/parameter name, with the wire name preserved when sanitization renames it. */
export function fieldName(name: string): { python: string; renamed: boolean } {
  const { identifier, renamed } = naming.memberName(name);
  return { python: identifier, renamed };
}

/** Every operation with its collision-free snake_case Python method name. */
export function operationIdents(model: ApiModel): Array<{ op: OperationModel; ident: string }> {
  const operations = model.services.flatMap((service) => service.operations);
  const idents = uniqueIdentifiers(
    operations.map((op) => op.name),
    { style: 'snake', reserved: PY }
  );
  return operations.map((op, index) => ({ op, ident: idents[index] }));
}

/**
 * The names a request method uses besides its parameters: the arguments it declares itself,
 * the runtime functions it calls, and the builtins it names. A parameter named after one of
 * them takes a suffixed binding instead (`send_2`), because a parameter would hide the
 * function or the type from the method body. `date` and `datetime` are left out: a method
 * names them only to decode a bare date, and `date` is a common query parameter.
 */
// prettier-ignore
export const METHOD_ARG_SLOTS = [
  'self', 'body', 'headers', 'timeout', 'retry', 'idempotency_key',
  'encode', 'decode', 'cast', 'resolve_auth', 'build_url', 'send', 'send_async', 'to_multipart',
  'multipart_arguments', 'read_envelope_headers', 'iter_sse', 'aiter_sse', 'iter_pages',
  'aiter_pages', 'iter_items', 'aiter_items', 'unexploded', 'with_query',
  'dict', 'str', 'int', 'float', 'bool',
];

/**
 * The Python argument of every path and query parameter. The request methods, the pagination
 * iterators, and the docs snippets all name them through this, so a call copied from one to
 * another keeps working. Every parameter is a separate argument, so path and query names
 * share one namespace with `METHOD_ARG_SLOTS`, and a repeat moves aside (`id`, `id_2`): a
 * description may legally use one name in two locations, and a signature that declared it
 * twice would not even parse. The wire name is untouched.
 */
export function methodArguments(op: OperationModel): {
  pathArgs: Array<{ param: ParamModel; python: string }>;
  queryArgs: Array<{ param: ParamModel; python: string }>;
} {
  const names = uniqueIdentifiers(
    [...op.pathParams, ...op.queryParams].map((param) => param.name),
    { style: 'snake', reserved: PY, taken: METHOD_ARG_SLOTS }
  );
  return {
    pathArgs: op.pathParams.map((param, index) => ({ param, python: names[index] })),
    queryArgs: op.queryParams.map((param, index) => ({
      param,
      python: names[op.pathParams.length + index],
    })),
  };
}
