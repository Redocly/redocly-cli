import type { Location } from '../../ref-utils.js';
import { parseRuntimeExpression } from '../../runtime-expressions/index.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

type ComponentType = 'parameters' | 'successActions' | 'failureActions';

const COMPONENT_NOUNS: Record<ComponentType, string> = {
  parameters: 'parameter',
  successActions: 'success action',
  failureActions: 'failure action',
};

type ComponentReference = {
  reference: string;
  componentType: ComponentType;
  location: Location;
  report: UserContext['report'];
};

export const SpecReusableObjectReferenceDefined: Arazzo1Rule = () => {
  const definedComponents = new Set<string>();
  // The components come after the workflows, so a reference is checked when the walk ends.
  const componentReferences: ComponentReference[] = [];

  // The names are the keys of the map: a component whose `$ref` does not resolve is still defined.
  function collectComponents(componentType: ComponentType) {
    return (components: unknown) => {
      if (!isPlainObject(components)) return;

      for (const name of Object.keys(components)) {
        definedComponents.add(`$components.${componentType}.${name}`);
      }
    };
  }

  // The list tells which component a Reusable Object must link to, so the lists are visited
  // instead of the Reusable Objects.
  function collectReferences(componentType: ComponentType) {
    return (list: unknown, { report, location, specVersion }: UserContext) => {
      // A list can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (!Array.isArray(list)) return;

      for (const [index, item] of list.entries()) {
        if (typeof item?.reference !== 'string') continue;

        // `spec-no-invalid-runtime-expressions` reports a reference that is not a runtime expression.
        try {
          parseRuntimeExpression(item.reference, {
            startRule: specVersion === 'arazzo1' ? 'Arazzo1Expression' : 'Arazzo1_1Expression',
          });
        } catch {
          continue;
        }

        componentReferences.push({
          reference: item.reference,
          componentType,
          location: location.child([index, 'reference']),
          report,
        });
      }
    };
  }

  return {
    NamedParameters: collectComponents('parameters'),
    NamedSuccessActions: collectComponents('successActions'),
    NamedFailureActions: collectComponents('failureActions'),
    Parameters: collectReferences('parameters'),
    // success and failure action parameters, added in Arazzo 1.1
    ActionParameters: collectReferences('parameters'),
    OnSuccessActionList: collectReferences('successActions'),
    OnFailureActionList: collectReferences('failureActions'),
    Root: {
      leave() {
        for (const { reference, componentType, location, report } of componentReferences) {
          const prefix = `$components.${componentType}.`;
          const noun = COMPONENT_NOUNS[componentType];

          if (!reference.startsWith(prefix) || reference === prefix) {
            report({
              message: `\`${reference}\` must reference a ${noun} in \`components.${componentType}\`, in the form \`${prefix}<name>\`.`,
              location,
              reference:
                'https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined',
            });
          } else if (!definedComponents.has(reference)) {
            report({
              message: `The ${noun} \`${reference.slice(prefix.length)}\` is not defined in \`components.${componentType}\`.`,
              location,
              reference:
                'https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined',
            });
          }
        }
      },
    },
  };
};
