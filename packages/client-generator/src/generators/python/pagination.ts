// The `pagination` stage: `<ident>_pages` / `<ident>_items` iterator methods for
// paginated operations, sync and async.

import {
  type ApiModel,
  type DateType,
  jsonSuccessSchema,
  type OperationModel,
} from '@redocly/client-generator';
import type { PythonPrinter } from '@redocly/client-generator/printers/python';

import { methodArguments, naming } from './naming.ts';
import { pythonType } from './types.ts';

/** `<ident>_pages` / `<ident>_items` iterator methods for a paginated operation. */
export function writePaginationWrappers(
  printer: PythonPrinter,
  op: OperationModel,
  ident: string,
  isAsync: boolean,
  itemType: string,
  dateType: DateType,
  model: ApiModel
): void {
  const success = jsonSuccessSchema(op);
  const pageType = success === undefined ? 'Any' : pythonType(success, dateType, model);
  // The iterators take the same arguments as the operation itself, so a name the method
  // moved aside (`id_2`) is the same name here. Path values are substituted, not dropped.
  const { pathArgs, queryArgs } = methodArguments(op);
  const positional = pathArgs.map(
    ({ param, python }) => `${python}: ${pythonType(param.schema, dateType, model)}`
  );
  const kwargs = [
    ...queryArgs.map(({ param, python }) => {
      const annotation = pythonType(param.schema, dateType, model);
      const optional = annotation.startsWith('Optional[') ? annotation : `Optional[${annotation}]`;
      return `${python}: ${optional} = None`;
    }),
    'headers: Optional[Dict[str, str]] = None',
    'timeout: Optional[float] = None',
    'retry: Optional[Dict[str, Any]] = None',
  ];
  const signature = ['self', ...positional, '*', ...kwargs].join(', ');
  const iterType = isAsync ? 'AsyncIterator' : 'Iterator';
  const pagesFn = isAsync ? 'aiter_pages' : 'iter_pages';
  const itemsFn = isAsync ? 'aiter_items' : 'iter_items';

  const writeCallClosure = () => {
    printer.line('_base: Dict[str, Any] = {}');
    for (const { param, python } of queryArgs) {
      printer.block(`if ${python} is not None:`, () => {
        printer.line(`_base[${naming.string(param.name)}] = encode(${python})`);
      });
    }
    const prefix = isAsync ? 'async def' : 'def';
    const awaitKw = isAsync ? 'await ' : '';
    printer.block(`${prefix} _page(_page_params: Dict[str, Any]) -> Tuple[Any, Any]:`, () => {
      printer.line(
        '_auth_headers, _auth_query = resolve_auth(_op.get("security") or [], self._auth)'
      );
      const pathDict = pathArgs
        .map(({ param, python }) => `${naming.string(param.name)}: ${python}`)
        .join(', ');
      printer.line(`_url = build_url(self._server_url, _op["path"], {${pathDict}})`);
      printer.line(
        `_response = ${awaitKw}${isAsync ? 'send_async' : 'send'}(self._http, self._config, _op, _url, method=_op["method"], ` +
          'headers={**_auth_headers, **(headers or {})}, params={**_page_params, **_auth_query}, ' +
          'timeout=timeout, retry=retry)'
      );
      printer.block('if not _response.is_success:', () => {
        printer.line(
          'raise ApiError(_url, _response.status_code, _response.reason_phrase, _safe_json(_response))'
        );
      });
      printer.line('return _safe_json(_response), _response');
    });
  };

  // pages: raw page JSON decoded into the page model per page.
  if (isAsync) {
    printer.block(`async def ${ident}_pages(${signature}) -> ${iterType}[${pageType}]:`, () => {
      printer.line(`_op = _OPERATIONS["${ident}"]`);
      writeCallClosure();
      printer.block(`async for _raw_page in ${pagesFn}(_page, _op["pagination"], _base):`, () => {
        printer.line(
          pageType === 'Any' ? 'yield _raw_page' : `yield decode(${pageType}, _raw_page)`
        );
      });
    });
    printer.blank();
    printer.block(`async def ${ident}_items(${signature}) -> ${iterType}[${itemType}]:`, () => {
      printer.line(`_op = _OPERATIONS["${ident}"]`);
      writeCallClosure();
      printer.block(`async for _raw_item in ${itemsFn}(_page, _op["pagination"], _base):`, () => {
        printer.line(
          itemType === 'Any' ? 'yield _raw_item' : `yield decode(${itemType}, _raw_item)`
        );
      });
    });
  } else {
    printer.block(`def ${ident}_pages(${signature}) -> ${iterType}[${pageType}]:`, () => {
      printer.line(`_op = _OPERATIONS["${ident}"]`);
      writeCallClosure();
      printer.line(
        pageType === 'Any'
          ? `return ${pagesFn}(_page, _op["pagination"], _base)`
          : `return (decode(${pageType}, _raw_page) for _raw_page in ${pagesFn}(_page, _op["pagination"], _base))`
      );
    });
    printer.blank();
    printer.block(`def ${ident}_items(${signature}) -> ${iterType}[${itemType}]:`, () => {
      printer.line(`_op = _OPERATIONS["${ident}"]`);
      writeCallClosure();
      printer.line(
        itemType === 'Any'
          ? `return ${itemsFn}(_page, _op["pagination"], _base)`
          : `return (decode(${itemType}, _raw_item) for _raw_item in ${itemsFn}(_page, _op["pagination"], _base))`
      );
    });
  }
  printer.blank();
}
