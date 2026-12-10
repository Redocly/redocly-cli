// The `types` stage: schema → Python type annotation.

import {
  type ApiModel,
  type DateType,
  deref,
  isNullable,
  type SchemaModel,
  unwrapNullable,
} from '@redocly/client-generator';

import { className, naming } from './naming.ts';

/** The Python type annotation for a schema (anonymous complex shapes collapse to Any-ish). */
export function pythonType(schema: SchemaModel, dateType: DateType, model: ApiModel): string {
  if (isNullable(schema)) {
    return `Optional[${pythonType(unwrapNullable(schema), dateType, model)}]`;
  }
  switch (schema.kind) {
    case 'scalar':
      // `dateType: Date` annotates date/date-time as stdlib objects; `_decode.py`
      // converts them from and to ISO strings on the wire.
      if (dateType === 'Date' && schema.scalar === 'string') {
        if (schema.metadata?.format === 'date-time') return 'datetime';
        if (schema.metadata?.format === 'date') return 'date';
      }
      return { string: 'str', integer: 'int', number: 'float', boolean: 'bool' }[schema.scalar];
    case 'array':
      return `List[${pythonType(schema.items, dateType, model)}]`;
    case 'record':
      return `Dict[str, ${pythonType(schema.value, dateType, model)}]`;
    case 'ref': {
      // A class cannot carry the null of a nullable object schema, so each reference does.
      const target = deref(schema, model);
      const nullableClass =
        target !== undefined &&
        isNullable(target) &&
        ['object', 'intersection'].includes(unwrapNullable(target).kind);
      return nullableClass ? `Optional[${className(schema.name)}]` : className(schema.name);
    }
    case 'literal':
      return `Literal[${naming.literal(schema.value)}]`;
    case 'enum':
      // Anonymous (inline) enums keep the wire scalar; only NAMED enums get classes.
      return { string: 'str', integer: 'int', number: 'float', boolean: 'bool' }[schema.scalar];
    case 'union':
      return `Union[${schema.members.map((member) => pythonType(member, dateType, model)).join(', ')}]`;
    case 'null':
      return 'None';
    case 'omit':
      // Python has no Omit; the base class is the honest annotation (readOnly
      // fields are server-managed and simply absent on requests).
      return className(schema.base);
    case 'object':
    case 'intersection':
    case 'unknown':
      return 'Any';
  }
}
