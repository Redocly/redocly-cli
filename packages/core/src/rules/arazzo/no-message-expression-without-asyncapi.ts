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
  // an `arazzo` source description defines workflows, not operations, so it is in neither collection
  const operationSourceTypes = new Set<string | undefined>();
  const operationSourceTypesByName = new Map<string, string | undefined>();
  let isStepWithoutMessage = false;

  // `undefined` when the source description of the step is not known or has no `type`
  function getStepSourceType(step: Step) {
    if (step.workflowId !== undefined) return 'arazzo';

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
      checkMessageExpressions(criterion.condition, ctx, ['condition']);
    },
    Outputs(outputs, ctx: UserContext) {
      checkMessageExpressions(outputs, ctx);
    },
  };
};
