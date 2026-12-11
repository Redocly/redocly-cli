import { getPropertyType, isNamedType } from '../../types/index.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { ConfigRule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

export const DeprecatedConfigProperties: ConfigRule = () => {
  return {
    any(node: unknown, { report, location, type }: UserContext) {
      if (!isPlainObject(node)) return;

      for (const key of Object.keys(node)) {
        if (type.deprecatedProperties && Object.hasOwn(type.deprecatedProperties, key)) {
          const { replacement } = type.deprecatedProperties[key];
          report({
            message: replacement
              ? `Property \`${key}\` is deprecated. Use \`${replacement}\` instead.`
              : `Property \`${key}\` is deprecated.`,
            location: location.child([key]).key(),
          });
          continue;
        }

        // A deprecated value, such as a `oneOf` branch with `deprecated: true`.
        const value = node[key];
        if (isPlainObject(value) || Array.isArray(value)) continue;
        const valueType = getPropertyType(type, key, value);
        if (!valueType || isNamedType(valueType) || !valueType.deprecated) continue;
        const { replacement } = valueType;
        report({
          message: replacement
            ? `Value \`${value}\` is deprecated. Use \`${replacement}\` instead.`
            : `Value \`${value}\` is deprecated.`,
          location: location.child([key]),
        });
      }
    },
  };
};
