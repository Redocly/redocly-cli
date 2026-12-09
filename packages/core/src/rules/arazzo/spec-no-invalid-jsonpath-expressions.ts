import parseJsonPath from 'jsonpath-rfc9535/parser';

import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { embeddedExpressions } from '../utils.js';

// RFC 9535 is the default version. An Expression Type Object can name an older draft with its own syntax.
function isRfc9535JsonPath(type: unknown): boolean {
  return isPlainObject(type)
    ? type.type === 'jsonpath' && type.version !== 'draft-goessner-dispatch-jsonpath-00'
    : type === 'jsonpath';
}

export const SpecNoInvalidJsonPathExpressions: Arazzo1Rule = () => {
  // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
  function checkJsonPath(
    type: unknown,
    value: unknown,
    { report, location }: UserContext,
    field: string
  ) {
    if (!isRfc9535JsonPath(type) || typeof value !== 'string') return;
    // An embedded runtime expression, such as `{$inputs.status}`, is replaced with its value when
    // the workflow runs, so the final JSONPath expression is not known before that.
    if (embeddedExpressions(value).length > 0) return;

    try {
      parseJsonPath(value);
    } catch {
      report({
        message: `\`${value}\` is not a valid JSONPath expression (RFC 9535).`,
        location: location.child([field]),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions',
      });
    }
  }

  return {
    CriterionObject(criterion, ctx) {
      checkJsonPath(criterion.type, criterion.condition, ctx, 'condition');
    },
    // added in Arazzo 1.1
    SelectorObject(selector, ctx) {
      checkJsonPath(selector.type, selector.selector, ctx, 'selector');
    },
    Replacement(replacement, ctx) {
      checkJsonPath(replacement.targetSelectorType, replacement.target, ctx, 'target');
    },
  };
};
