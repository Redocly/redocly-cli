import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import { SOURCE_DESCRIPTION_REFERENCE, withDetectedTypes } from '../utils.js';

export const SpecStepChannelPathAsyncAPI: Arazzo1Rule = () => {
  let definedSourceDescriptions: SourceDescription[] = [];

  return {
    SourceDescriptions(sourceDescriptions, ctx) {
      definedSourceDescriptions = withDetectedTypes(sourceDescriptions, ctx);
    },
    Step(step, { report, location }) {
      // A `channelPath` can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (typeof step.channelPath !== 'string') return;

      // The `spec-sourceDescriptions-defined` rule reports a `channelPath` that names no source
      // description, or one that is not defined.
      const sourceDescriptionName = step.channelPath.match(SOURCE_DESCRIPTION_REFERENCE)?.[1];
      if (!sourceDescriptionName) return;

      const sourceDescription = definedSourceDescriptions.find(
        (definedSourceDescription) => definedSourceDescription?.name === sourceDescriptionName
      );
      // a source description of an unknown type can still be an AsyncAPI description
      if (sourceDescription?.type !== 'openapi' && sourceDescription?.type !== 'arazzo') return;

      report({
        message: `The \`channelPath\` must reference a channel of an \`asyncapi\` source description, but \`${sourceDescriptionName}\` has the \`${sourceDescription.type}\` type.`,
        location: location.child(['channelPath']),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-channelpath-asyncapi',
      });
    },
  };
};
