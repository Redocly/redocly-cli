import type { Step } from '../../typings/arazzo.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

// The name in `$sourceDescriptions.<name>.<reference>` and in `{$sourceDescriptions.<name>.url}#/paths/...`
const SOURCE_DESCRIPTION_REFERENCE = /\$sourceDescriptions\.([^.}#]+)/;

// `$message.` followed by one of the sources the runtime expression grammar allows after it,
// so a sentence that ends with `$message.` is not taken for an expression
const MESSAGE_EXPRESSION = /\$message\.(header|query|path|body|payload)/;

export const NoMessageExpressionWithoutAsyncAPI: Arazzo1Rule = () => {
  const sourceDescriptionTypes = new Map<string, string | undefined>();
  // an `arazzo` source description defines workflows, not operations
  const operationSourceTypes: Array<string | undefined> = [];
  let isStepWithoutMessage = false;

  // `undefined` when the source description is not known or has no `type`
  function getStepSourceType(step: Step) {
    if (step.workflowId !== undefined) return 'arazzo';

    const reference = step.operationId ?? step.operationPath ?? step.channelPath;
    if (typeof reference !== 'string') return undefined;

    // Respect also accepts the short form <sourceDescriptionName>.<operationId>
    const sourceName =
      reference.match(SOURCE_DESCRIPTION_REFERENCE)?.[1] ?? reference.split('.')[0];
    if (sourceDescriptionTypes.has(sourceName)) return sourceDescriptionTypes.get(sourceName);

    // a plain `operationId` belongs to the only source description that defines operations
    return operationSourceTypes.length === 1 ? operationSourceTypes[0] : undefined;
  }

  // A request body payload and a parameter value can nest expressions at any depth.
  function checkMessageExpressions(value: unknown, ctx: UserContext, path: string[] = []) {
    if (!isStepWithoutMessage) return;

    if (typeof value === 'string') {
      if (!MESSAGE_EXPRESSION.test(value)) return;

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
      for (const sourceDescription of sourceDescriptions) {
        if (typeof sourceDescription?.name !== 'string') continue;

        sourceDescriptionTypes.set(sourceDescription.name, sourceDescription.type);
        if (sourceDescription.type !== 'arazzo') {
          operationSourceTypes.push(sourceDescription.type);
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
      checkMessageExpressions(criterion.condition, ctx, ['condition']);
    },
    Outputs(outputs, ctx: UserContext) {
      checkMessageExpressions(outputs, ctx);
    },
  };
};
