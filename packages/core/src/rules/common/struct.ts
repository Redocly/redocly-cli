import { isRef } from '../../ref-utils.js';
import { isNamedType, SpecExtension } from '../../types/index.js';
import { getOwn } from '../../utils/get-own.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type {
  Oas3Rule,
  Oas2Rule,
  Async2Rule,
  Async3Rule,
  Arazzo1Rule,
  Overlay1Rule,
  OpenRpc1Rule,
  ConfigRule,
} from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { oasTypeOf, matchesJsonSchemaType, getSuggest, validateSchemaEnumType } from '../utils.js';

function minItemsMessage(listName: string | number, minItems: number) {
  return `The \`${listName}\` list must have at least ${minItems === 1 ? 'one entry' : `${minItems} entries`}.`;
}

export const Struct:
  | ConfigRule
  | Oas3Rule
  | Oas2Rule
  | Async2Rule
  | Async3Rule
  | Arazzo1Rule
  | Overlay1Rule
  | OpenRpc1Rule = () => {
  return {
    // oxlint-disable-next-line sonarjs/cognitive-complexity
    any(
      node: any,
      { report, type, location, rawLocation, key, resolve, specVersion, ignoreNextVisitorsOnNode }
    ) {
      const nodeType = oasTypeOf(node);
      const refLocation = rawLocation !== location ? rawLocation : undefined;

      if (type.items) {
        if (nodeType !== 'array') {
          report({
            message: `Expected type \`${type.name}\` (array) but got \`${nodeType}\``,
            from: refLocation,
          });
          ignoreNextVisitorsOnNode();
        } else if (type.minItems !== undefined && node.length < type.minItems) {
          report({
            message: minItemsMessage(key, type.minItems),
            from: refLocation,
          });
        }
        return;
      } else if (
        nodeType === 'boolean' &&
        type.name === 'Schema' &&
        (specVersion === 'oas3_1' || specVersion === 'oas3_2')
      ) {
        return; // OpenAPI 3.1 and 3.2 accept `true` and `false` as a Schema Object
      } else if (nodeType !== 'object') {
        if (type !== SpecExtension) {
          // do not validate unknown extensions structure
          report({
            message: `Expected type \`${type.name}\` (object) but got \`${nodeType}\``,
            from: refLocation,
          });
        }
        ignoreNextVisitorsOnNode();
        return;
      }

      const required =
        typeof type.required === 'function' ? type.required(node, key) : type.required;

      for (const propName of required || []) {
        if (!(node as object).hasOwnProperty(propName)) {
          report({
            message: `The field \`${propName}\` must be present on this level.`,
            from: refLocation,
            location: [{ reportOnKey: true }],
          });
        }
      }

      const allowed = type.allowed?.(node);
      if (allowed && isPlainObject(node)) {
        for (const propName in node) {
          if (
            allowed.includes(propName) ||
            (type.extensionsPrefix && propName.startsWith(type.extensionsPrefix)) ||
            !Object.keys(type.properties).includes(propName)
          ) {
            continue;
          }
          report({
            message: `The field \`${propName}\` is not allowed here.`,
            from: refLocation,
            location: location.child([propName]).key(),
          });
        }
      }

      const requiredOneOf = type.requiredOneOf || null;
      if (requiredOneOf) {
        let hasProperty = false;
        for (const propName of requiredOneOf || []) {
          if ((node as object).hasOwnProperty(propName)) {
            hasProperty = true;
          }
        }
        if (!hasProperty)
          report({
            message: `Must contain at least one of the following fields: ${type.requiredOneOf?.join(
              ', '
            )}.`,
            from: refLocation,
            location: [{ reportOnKey: true }],
          });
      }

      for (const propName of Object.keys(node)) {
        const propLocation = location.child([propName]);
        let propValue = node[propName];

        let propType = getOwn(type.properties, propName);
        if (propType === undefined) propType = type.additionalProperties;
        if (typeof propType === 'function') propType = propType(propValue, propName);

        if (isNamedType(propType)) {
          continue; // do nothing for named schema, it is executed with the next any call
        }

        const propSchema = propType;
        const propValueType = oasTypeOf(propValue);

        if (propSchema === undefined) {
          if (propName.startsWith('x-')) continue;
          report({
            message: `Property \`${propName}\` is not expected here.`,
            suggest: getSuggest(propName, Object.keys(type.properties)),
            from: refLocation,
            location: propLocation.key(),
          });
          continue;
        }

        if (propSchema === null) {
          continue; // just defined, no validation
        }

        if (propSchema.resolvable !== false && isRef(propValue)) {
          propValue = resolve(propValue).node;
        }

        if (propSchema.items && propSchema.items?.enum && Array.isArray(propValue)) {
          for (let i = 0; i < propValue.length; i++) {
            validateSchemaEnumType(
              propSchema.items?.enum,
              propValue[i],
              propName,
              refLocation,
              {
                report,
                location: location.child([propName, i]),
              } as UserContext,
              propSchema.items?.documentationLink
            );
          }
        }

        if (propSchema.enum) {
          validateSchemaEnumType(
            propSchema.enum,
            propValue,
            propName,
            refLocation,
            {
              report,
              location: location.child([propName]),
            } as UserContext,
            propSchema.documentationLink
          );
        } else if (propSchema.type && !matchesJsonSchemaType(propValue, propSchema.type, false)) {
          report({
            message: `Expected type \`${propSchema.type}\` but got \`${propValueType}\`.`,
            from: refLocation,
            location: propLocation,
          });
          ignoreNextVisitorsOnNode();
        } else if (propValueType === 'array' && propSchema.items?.type) {
          const itemsType = propSchema.items?.type;
          for (let i = 0; i < propValue.length; i++) {
            const item = propValue[i];
            if (!matchesJsonSchemaType(item, itemsType, false)) {
              report({
                message: `Expected type \`${itemsType}\` but got \`${oasTypeOf(item)}\`.`,
                from: refLocation,
                location: propLocation.child([i]),
              });
            }
          }
        }

        if (
          propSchema.minItems !== undefined &&
          Array.isArray(propValue) &&
          propValue.length < propSchema.minItems
        ) {
          report({
            message: minItemsMessage(propName, propSchema.minItems),
            from: refLocation,
            location: propLocation,
          });
        }

        // A type built from a JSON Schema keeps `pattern` as a string, and struct does not check it.
        if (
          propSchema.pattern instanceof RegExp &&
          typeof propValue === 'string' &&
          !propSchema.pattern.test(propValue)
        ) {
          report({
            message:
              propSchema.patternMessage ??
              `The "${propName}" field must match the pattern "${propSchema.pattern.source}".`,
            from: refLocation,
            location: propLocation,
          });
        }

        if (typeof propSchema.minimum === 'number') {
          if (propSchema.minimum > node[propName]) {
            report({
              message: `The value of the ${propName} field must be greater than or equal to ${propSchema.minimum}`,
              from: refLocation,
              location: location.child([propName]),
            });
          }
        }
      }
    },
  };
};
