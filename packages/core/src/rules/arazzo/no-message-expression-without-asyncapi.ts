import type { Step } from '../../typings/arazzo.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

// The name in `$sourceDescriptions.<name>.<reference>` and in `{$sourceDescriptions.<name>.url}#/paths/...`
const SOURCE_DESCRIPTION_REFERENCE = /\$sourceDescriptions\.([^.}#]+)/;

// A value is an expression when it starts with `$`, and it embeds an expression inside `{}`.
// Other text that mentions `$message.` is sent as it is.
const MESSAGE_EXPRESSION = /^\$message\.|\{\s*\$message\./;

// A condition also uses an expression as an operand, such as `$message.payload#/status == 'ready'`.
const MESSAGE_EXPRESSION_IN_CONDITION = /\$message\./;

export const NoMessageExpressionWithoutAsyncAPI: Arazzo1Rule = () => {
  // an `arazzo` source description defines workflows, not operations, so it is in neither collection
  const operationSourceTypes = new Set<string | undefined>();
  const operationSourceTypesByName = new Map<string, string | undefined>();
  let isStepWithoutMessage = false;

  // `undefined` when the source description of the step is not known or has no `type`
  function getStepSourceType(step: Step) {
    if (step.workflowId !== undefined) return 'arazzo';
    // the Respect `x-operation` extension sends an HTTP request, as a call to an OpenAPI operation does
    if (step['x-operation'] !== undefined) return 'openapi';

    // a step with `channelPath` calls an AsyncAPI channel, so it is never reported
    const reference = step.operationId ?? step.operationPath;
    if (typeof reference !== 'string') return undefined;

    const sourceName = reference.match(SOURCE_DESCRIPTION_REFERENCE)?.[1];
    if (sourceName) return operationSourceTypesByName.get(sourceName);

    // Respect also accepts the short form <sourceDescriptionName>.<operationId>
    const [shortFormName, ...operationIdParts] = reference.split('.');
    if (operationIdParts.length > 0 && operationSourceTypesByName.has(shortFormName)) {
      return operationSourceTypesByName.get(shortFormName);
    }

    // An `operationId` without a source name belongs to one of the source descriptions that
    // define operations, so the kind of the step is known when they all have the same type.
    return operationSourceTypes.size === 1 ? [...operationSourceTypes][0] : undefined;
  }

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
    SourceDescriptions(sourceDescriptions) {
      // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (!Array.isArray(sourceDescriptions)) return;

      for (const sourceDescription of sourceDescriptions) {
        if (sourceDescription?.type === 'arazzo') continue;

        // every other source description counts: one without a `name` still defines operations,
        // and the `type` of one behind a `$ref` is not known here
        operationSourceTypes.add(sourceDescription?.type);
        if (typeof sourceDescription?.name === 'string') {
          operationSourceTypesByName.set(sourceDescription.name, sourceDescription.type);
        }
      }
    },
    Step: {
      enter(step, { specVersion }: UserContext) {
        // `$message` was added in Arazzo 1.1: in 1.0 it is not a runtime expression at all
        if (specVersion === 'arazzo1') return;

        const sourceType = getStepSourceType(step);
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
