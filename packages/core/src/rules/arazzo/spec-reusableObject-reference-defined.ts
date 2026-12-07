import type { Location } from '../../ref-utils.js';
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

  function collectComponent(componentType: ComponentType) {
    return (_component: unknown, { key }: UserContext) => {
      definedComponents.add(`$components.${componentType}.${key}`);
    };
  }

  // The list tells which component a Reusable Object must link to, so the lists are visited
  // instead of the Reusable Objects.
  function collectReferences(componentType: ComponentType) {
    return (list: unknown, { report, location }: UserContext) => {
      // A list can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (!Array.isArray(list)) return;

      for (const [index, item] of list.entries()) {
        if (typeof item?.reference !== 'string') continue;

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
    NamedParameters: { Parameter: collectComponent('parameters') },
    NamedSuccessActions: { SuccessActionObject: collectComponent('successActions') },
    NamedFailureActions: { FailureActionObject: collectComponent('failureActions') },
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

          if (!reference.startsWith(prefix)) {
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
