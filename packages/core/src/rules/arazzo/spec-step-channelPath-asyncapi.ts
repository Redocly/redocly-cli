import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';

// The name in `$sourceDescriptions.<name>#/channels/...` and in `{$sourceDescriptions.<name>.url}#/channels/...`
const SOURCE_DESCRIPTION_REFERENCE = /\$sourceDescriptions\.([^.}#]+)/;

export const SpecStepChannelPathAsyncAPI: Arazzo1Rule = () => {
  let definedSourceDescriptions: SourceDescription[] = [];

  return {
    SourceDescriptions(sourceDescriptions) {
      definedSourceDescriptions = sourceDescriptions;
    },
    Step(step, { report, location }) {
      // A `channelPath` can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (typeof step.channelPath !== 'string') return;

      const sourceDescriptionName = step.channelPath.match(SOURCE_DESCRIPTION_REFERENCE)?.[1];
      // a `channelPath` that names no source description can point at any of them
      const referencedSourceDescriptions = sourceDescriptionName
        ? definedSourceDescriptions.filter(
            (sourceDescription) => sourceDescription?.name === sourceDescriptionName
          )
        : definedSourceDescriptions;

      // the `spec-sourceDescriptions-defined` rule reports a source description that is not defined
      if (sourceDescriptionName && referencedSourceDescriptions.length === 0) return;

      // a source description with a missing or an unknown `type` can still be an AsyncAPI description
      const canReferenceAsyncApi = referencedSourceDescriptions.some(
        (sourceDescription) =>
          sourceDescription?.type !== 'openapi' && sourceDescription?.type !== 'arazzo'
      );
      if (canReferenceAsyncApi) return;

      report({
        message: sourceDescriptionName
          ? `The \`channelPath\` must reference a channel of an \`asyncapi\` source description, but \`${sourceDescriptionName}\` has the \`${referencedSourceDescriptions[0].type}\` type.`
          : 'The `channelPath` must reference a channel of an `asyncapi` source description, but `sourceDescriptions` defines none.',
        location: location.child(['channelPath']),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-channelpath-asyncapi',
      });
    },
  };
};
