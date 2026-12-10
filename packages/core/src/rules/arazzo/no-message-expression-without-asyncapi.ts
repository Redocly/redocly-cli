import type { SourceDescription } from '../../typings/arazzo.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { getArazzoStepSourceType } from '../utils.js';

// A value is an expression when it starts with `$`, and it embeds an expression inside `{}`.
// Other text that mentions `$message.` is sent as it is.
const MESSAGE_EXPRESSION = /^\$message\.|\{\s*\$message\./;

// A condition also uses an expression as an operand, such as `$message.payload#/status == 'ready'`.
const MESSAGE_EXPRESSION_IN_CONDITION = /\$message\./;

export const NoMessageExpressionWithoutAsyncAPI: Arazzo1Rule = () => {
  let sourceDescriptions: SourceDescription[] = [];
  let isStepWithoutMessage = false;

  // A request body payload and a parameter value can nest expressions at any depth.
  function checkMessageExpressions(
    value: unknown,
    ctx: UserContext,
    path: string[] = [],
    messageExpression = MESSAGE_EXPRESSION
  ) {
    if (!isStepWithoutMessage) return;

    if (typeof value === 'string') {
      if (!messageExpression.test(value)) return;

      ctx.report({
        message:
          '`$message` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.',
        location: ctx.location.child(path),
        reference:
          'https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi',
      });
    } else if (isPlainObject(value) || Array.isArray(value)) {
      for (const [key, nestedValue] of Object.entries(value)) {
        checkMessageExpressions(nestedValue, ctx, [...path, key]);
      }
    }
  }

  return {
    SourceDescriptions(definedSourceDescriptions) {
      // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (Array.isArray(definedSourceDescriptions)) sourceDescriptions = definedSourceDescriptions;
    },
    Step: {
      enter(step, { specVersion }: UserContext) {
        // `$message` was added in Arazzo 1.1: in 1.0 it is not a runtime expression at all
        if (specVersion === 'arazzo1') return;

        const sourceType = getArazzoStepSourceType(step, sourceDescriptions);
        isStepWithoutMessage = sourceType === 'openapi' || sourceType === 'arazzo';
      },
      leave() {
        isStepWithoutMessage = false;
      },
    },
    Parameters(parameters, ctx: UserContext) {
      checkMessageExpressions(parameters, ctx);
    },
    ActionParameters(parameters, ctx: UserContext) {
      checkMessageExpressions(parameters, ctx);
    },
    RequestBody(requestBody, ctx: UserContext) {
      checkMessageExpressions(requestBody, ctx);
    },
    CriterionObject(criterion, ctx: UserContext) {
      checkMessageExpressions(criterion.context, ctx, ['context']);
      checkMessageExpressions(
        criterion.condition,
        ctx,
        ['condition'],
        MESSAGE_EXPRESSION_IN_CONDITION
      );
    },
    Outputs(outputs, ctx: UserContext) {
      checkMessageExpressions(outputs, ctx);
    },
  };
};
