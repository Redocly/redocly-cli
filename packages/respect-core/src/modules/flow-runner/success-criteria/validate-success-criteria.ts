import { isPlainObject } from '@redocly/openapi-core';

import {
  type CriterionObject,
  type RegexpSuccessCriteria,
  type JsonPathSuccessCriteria,
} from '../../../types.js';

export function isRegexpSuccessCriteria(
  criteria: CriterionObject
): criteria is RegexpSuccessCriteria {
  return (criteria as RegexpSuccessCriteria).type === 'regex';
}

export function isJSONPathSuccessCriteria(
  criteria: CriterionObject
): criteria is JsonPathSuccessCriteria {
  const typeValue = (criteria as JsonPathSuccessCriteria)?.type;

  return typeValue === 'jsonpath' || (isPlainObject(typeValue) && typeValue.type === 'jsonpath');
}

function isSimpleSuccessCriteria({ type }: CriterionObject): boolean {
  return !type || type === 'simple';
}

// Arazzo also defines the `xpath` type, and a description that is not linted can have any type.
export function getUnsupportedCriterionMessage(criteria: CriterionObject): string | undefined {
  if (
    isSimpleSuccessCriteria(criteria) ||
    isRegexpSuccessCriteria(criteria) ||
    isJSONPathSuccessCriteria(criteria)
  ) {
    return undefined;
  }

  const { type } = criteria;
  const typeName = isPlainObject(type) ? type.type : type;

  return `The \`${typeName}\` type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.`;
}

export const ALLOWED_EXPRESSION_KEYS = [
  '$url',
  '$method',
  '$statusCode',
  '$request',
  '$response',
  '$inputs',
  '$outputs',
  '$steps',
  '$workflows',
  '$sourceDescriptions',
  '$components',
];

export function validateSuccessCriteria(successCriteria: CriterionObject[]) {
  successCriteria.forEach((criteria: CriterionObject) => {
    const { condition } = criteria;

    if (isRegexpSuccessCriteria(criteria)) {
      const { context } = criteria;
      const regex = /\$[a-zA-Z_]\w*/g;
      const matches = context.match(regex);

      if (!matches) {
        throw new Error(`"${context}" does not contain any valid context.`);
      }

      const invalidKeys = matches.filter((key: string) => !ALLOWED_EXPRESSION_KEYS.includes(key));

      if (invalidKeys.length) {
        throw new Error(`Success criteria context "${context}" is not allowed.`);
      }
    } else if (isJSONPathSuccessCriteria(criteria)) {
      if (!criteria.context) {
        throw new Error(`jsonpath success criteria context is required.`);
      }

      if (!criteria.condition) {
        throw new Error(`jsonpath success criteria condition is required.`);
      }
    } else if (isSimpleSuccessCriteria(criteria)) {
      const regex = /\$[a-zA-Z_]\w*/g;
      const matches = condition.match(regex);

      if (!matches) {
        return;
      }

      const invalidKeys = matches.filter((key: string) => !ALLOWED_EXPRESSION_KEYS.includes(key));

      if (invalidKeys.length) {
        throw new Error(`Success criteria condition ${condition} is not allowed.`);
      }
    }
  });
}
