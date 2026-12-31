import { type Location } from '../../ref-utils.js';
import type { OasRef } from '../../typings/openapi.js';
import { isNotEmptyArray } from '../../utils/is-not-empty-array.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Async2Rule, Async3Rule, Arazzo1Rule, Oas2Rule, Oas3Rule } from '../../visitors.js';
import type { ResolveResult, UserContext } from '../../walk.js';
import { type AnySchema, schemaHasProperty } from '../utils.js';

type EnclosingSchema = { schema: AnySchema; propertyPath: string[] };

// the property names from `parent` to a schema written in it;
// a composition member has none, because it describes the same value
const findPropertyPath = (parent: AnySchema, schema: AnySchema | OasRef): string[] | undefined => {
  const isMember = (member: AnySchema) => member === schema;
  if (
    parent.allOf?.some(isMember) ||
    parent.anyOf?.some(isMember) ||
    parent.oneOf?.some(isMember)
  ) {
    return [];
  }
  const properties = parent.properties ?? {};
  const propertyName = Object.keys(properties).find((name) => properties[name] === schema);
  return propertyName === undefined ? undefined : [propertyName];
};

export const NoRequiredSchemaPropertiesUndefined:
  | Oas3Rule
  | Oas2Rule
  | Async3Rule
  | Async2Rule
  | Arazzo1Rule = () => {
  const parents: AnySchema[] = [];
  const validatedRefNodes = new Set<unknown>();

  // the schemas written around `schema` can define what it requires; a $ref ends the search,
  // because the walker visits its target only once, from whichever usage comes first;
  // under `not`, `required` names the properties that must be absent, so there is no result
  const findEnclosingSchemas = (
    schema: AnySchema | OasRef,
    parentIndex = parents.length - 1,
    propertyPath: string[] = []
  ): EnclosingSchema[] | undefined => {
    if (parentIndex < 0) return [];
    const parent = parents[parentIndex];
    if (parent.not === schema) return undefined;

    const propertyPathFromParent = findPropertyPath(parent, schema);
    if (propertyPathFromParent === undefined) return [];

    const parentPropertyPath = [...propertyPathFromParent, ...propertyPath];
    const outerSchemas = findEnclosingSchemas(parent, parentIndex - 1, parentPropertyPath);
    return outerSchemas && [{ schema: parent, propertyPath: parentPropertyPath }, ...outerSchemas];
  };

  const reportUndefinedRequired = (
    schema: AnySchema,
    schemaLocation: Location,
    ctx: UserContext
  ) => {
    if (!isNotEmptyArray<string>(schema.required)) return;

    const enclosingSchemas = findEnclosingSchemas(schema);
    if (enclosingSchemas === undefined) return;

    const searchedSchemas = [{ schema, propertyPath: [] }, ...enclosingSchemas];
    for (const [i, requiredProperty] of schema.required.entries()) {
      if (
        !searchedSchemas.some((searched) =>
          schemaHasProperty(
            searched.schema,
            [...searched.propertyPath, requiredProperty],
            ctx,
            new Set(),
            schemaLocation
          )
        )
      ) {
        ctx.report({
          message: `Required property '${requiredProperty}' is not defined.`,
          location: schemaLocation.child(['required', i]),
          reference:
            'https://redocly.com/docs/cli/rules/common/no-required-schema-properties-undefined',
        });
      }
    }
  };

  return {
    ref: {
      leave(refNode: OasRef, ctx: UserContext, resolved: ResolveResult<AnySchema>) {
        if (ctx.type.name !== 'Schema') return;

        // composed $refs are never visited as Schema nodes, so the `required` sibling
        // keywords of the ref itself and of the chain hops are validated here
        const composedSchemas = [
          { node: refNode as unknown, location: ctx.location },
          ...(resolved.chain ?? []),
        ];
        for (const { node, location } of composedSchemas) {
          if (!isPlainObject(node) || validatedRefNodes.has(node)) {
            continue;
          }
          validatedRefNodes.add(node);
          reportUndefinedRequired(node as AnySchema, location, ctx);
        }
      },
    },
    Schema: {
      leave(_: AnySchema) {
        parents.pop();
      },
      enter(currentSchema: AnySchema, ctx: UserContext) {
        reportUndefinedRequired(currentSchema, ctx.location, ctx);
        parents.push(currentSchema);
      },
    },
  };
};
