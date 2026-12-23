import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';

export const SPEC_STEP_OPERATION_ID_RESOLVED_RULE_ID = 'spec-step-operationId-resolved';

// `lintDocument` loads the OpenAPI and AsyncAPI source descriptions and stores their operation ids by `url`
export type SpecStepOperationIdResolvedData = {
  operationIdsBySourceUrl?: Map<string, Set<string>>;
  // read from the documents of the source descriptions without a `type`
  detectedTypesBySourceUrl?: Map<string, SourceDescription['type']>;
};

export const SpecStepOperationIdResolved: Arazzo1Rule = () => {
  // `undefined` marks a source description whose operations cannot be read
  const operationIdsBySourceName = new Map<string, Set<string> | undefined>();
  // an `arazzo` source description defines workflows, not operations
  const operationSourceNames: string[] = [];

  return {
    SourceDescriptions(sourceDescriptions, { getVisitorData }) {
      // the visitor data is an untyped store, so its shape is asserted here
      const { operationIdsBySourceUrl, detectedTypesBySourceUrl } =
        getVisitorData() as SpecStepOperationIdResolvedData;

      for (const sourceDescription of sourceDescriptions) {
        if (typeof sourceDescription?.name !== 'string') continue;

        const type = sourceDescription.type ?? detectedTypesBySourceUrl?.get(sourceDescription.url);

        // without a known type, the source description can define only workflows
        if (type !== undefined && type !== 'arazzo') {
          operationSourceNames.push(sourceDescription.name);
        }

        if (type === 'openapi' || type === 'asyncapi') {
          operationIdsBySourceName.set(
            sourceDescription.name,
            operationIdsBySourceUrl?.get(sourceDescription.url)
          );
        } else if (type === 'arazzo') {
          operationIdsBySourceName.set(sourceDescription.name, new Set());
        } else {
          operationIdsBySourceName.set(sourceDescription.name, undefined);
        }
      }
    },
    Step(step, { report, location }) {
      const stepOperationId = step.operationId;
      if (typeof stepOperationId !== 'string') return;

      const reportUnresolved = (message: string) =>
        report({
          message,
          location: location.child(['operationId']),
          reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved',
        });

      if (stepOperationId.startsWith('$sourceDescriptions.')) {
        const [, sourceName, ...operationIdParts] = stepOperationId.split('.');
        const operationId = operationIdParts.join('.');
        const operationIds = operationIdsBySourceName.get(sourceName);

        if (!operationIdsBySourceName.has(sourceName)) {
          reportUnresolved(
            `The source description \`${sourceName}\` is not defined in \`sourceDescriptions\`.`
          );
        } else if (operationIds && !operationIds.has(operationId)) {
          reportUnresolved(
            `The operation \`${operationId}\` is not defined in the source description \`${sourceName}\`.`
          );
        }
        return;
      }

      // Respect also accepts the short form <sourceDescriptionName>.<operationId>
      const [sourceName, ...operationIdParts] = stepOperationId.split('.');
      const shortFormOperationIds = operationIdsBySourceName.get(sourceName);
      const isShortForm =
        operationIdParts.length > 0 &&
        operationIdsBySourceName.has(sourceName) &&
        (!shortFormOperationIds || shortFormOperationIds.has(operationIdParts.join('.')));
      if (isShortForm) return;

      if (operationSourceNames.length > 1) {
        reportUnresolved(
          `The operation \`${stepOperationId}\` must name its source description, because several are defined: ${operationSourceNames.join(', ')}. Use \`$sourceDescriptions.<name>.${stepOperationId}\` to pick one.`
        );
        return;
      }

      const isDefinedOrCannotBeChecked = [...operationIdsBySourceName.values()].some(
        (operationIds) => !operationIds || operationIds.has(stepOperationId)
      );
      if (isDefinedOrCannotBeChecked) return;

      reportUnresolved(
        `The operation \`${stepOperationId}\` is not defined in any of the source descriptions.`
      );
    },
  };
};
