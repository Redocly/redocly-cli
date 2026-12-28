import type { OnFailureObject, OnSuccessObject } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { SOURCE_DESCRIPTION_REFERENCE, withDetectedTypes } from '../utils.js';

// These fields must name the source description. A `workflowId` can also be a workflow of the same
// document, and the `spec-step-operationId-resolved` rule checks `operationId`.
const STEP_PATH_FIELDS = [
  'operationPath',
  'channelPath', // added in Arazzo 1.1
] as const;

export const SpecSourceDescriptionsDefined: Arazzo1Rule = () => {
  const sourceDescriptionNames = new Set<string>();
  // Respect also resolves an `operationPath` that starts with the `url` of an OpenAPI or an Arazzo
  // source description. One of an unknown type can be either of them.
  const operationSourceUrls = new Set<string>();

  // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
  function checkReference(
    value: unknown,
    { report, location }: UserContext,
    path: Array<string | number>
  ) {
    if (typeof value !== 'string') return;

    const sourceDescriptionName = value.match(SOURCE_DESCRIPTION_REFERENCE)?.[1];
    if (sourceDescriptionName && !sourceDescriptionNames.has(sourceDescriptionName)) {
      report({
        message: `Source description \`${sourceDescriptionName}\` is not defined in \`sourceDescriptions\`.`,
        location: location.child(path),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined',
      });
    }
  }

  function checkActionWorkflowId(action: OnSuccessObject | OnFailureObject, ctx: UserContext) {
    // the `workflowId` of an `end` action is not relevant, so it references nothing
    if (action.type === 'end') return;

    checkReference(action.workflowId, ctx, ['workflowId']);
  }

  return {
    SourceDescriptions(sourceDescriptions, ctx) {
      for (const sourceDescription of withDetectedTypes(sourceDescriptions, ctx)) {
        const name = sourceDescription?.name;
        if (typeof name === 'string') sourceDescriptionNames.add(name);

        if (
          (sourceDescription?.type === undefined ||
            sourceDescription.type === 'openapi' ||
            sourceDescription.type === 'arazzo') &&
          typeof sourceDescription?.url === 'string'
        ) {
          operationSourceUrls.add(sourceDescription.url);
        }
      }
    },
    Step(step, ctx) {
      for (const field of STEP_PATH_FIELDS) {
        const path = step[field];
        if (typeof path !== 'string') continue;

        if (SOURCE_DESCRIPTION_REFERENCE.test(path)) {
          checkReference(path, ctx, [field]);
          continue;
        }

        const [documentUrl] = path.split('#');
        if (field === 'operationPath' && operationSourceUrls.has(documentUrl)) continue;

        ctx.report({
          message: `The \`${field}\` must reference a source description with a runtime expression, for example \`{$sourceDescriptions.<name>.url}\`.`,
          location: ctx.location.child([field]),
          reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined',
        });
      }

      checkReference(step.workflowId, ctx, ['workflowId']);

      // added in Arazzo 1.1
      if (Array.isArray(step.dependsOn)) {
        for (const [index, dependency] of step.dependsOn.entries()) {
          checkReference(dependency, ctx, ['dependsOn', index]);
        }
      }
    },
    SuccessActionObject: checkActionWorkflowId,
    FailureActionObject: checkActionWorkflowId,
  };
};
