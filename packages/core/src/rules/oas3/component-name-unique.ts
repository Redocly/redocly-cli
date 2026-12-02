import { parsePointer, type Location } from '../../ref-utils.js';
import type {
  Oas3Definition,
  Oas3_1Definition,
  Oas3_2Definition,
  Oas3Parameter,
  Oas3RequestBody,
  Oas3Response,
  Oas3Schema,
  Oas3_1Schema,
  OasRef,
} from '../../typings/openapi.js';
import { componentNameFromTitle } from '../../utils/component-name-from-title.js';
import { effectiveRefTarget } from '../../utils/effective-ref-target.js';
import { isSupportedExtension } from '../../utils/is-supported-extension.js';
import type { Oas2Rule, Oas3Rule, Oas3Visitor } from '../../visitors.js';
import type { Problem, UserContext } from '../../walk.js';

type AnyOas3Definition = Oas3Definition | Oas3_1Definition | Oas3_2Definition;

const TYPE_NAME_SCHEMA = 'Schema';
const TYPE_NAME_PARAMETER = 'Parameter';
const TYPE_NAME_RESPONSE = 'Response';
const TYPE_NAME_REQUEST_BODY = 'RequestBody';

const TYPE_NAME_TO_OPTION_COMPONENT_NAME: { [key: string]: string } = {
  [TYPE_NAME_SCHEMA]: 'schemas',
  [TYPE_NAME_PARAMETER]: 'parameters',
  [TYPE_NAME_RESPONSE]: 'responses',
  [TYPE_NAME_REQUEST_BODY]: 'requestBodies',
};

type ComponentsMapValue = Map<string, { name: string; location: Location }>;

export const ComponentNameUnique: Oas3Rule | Oas2Rule = (options) => {
  const components = new Map<string, ComponentsMapValue>();
  const schemasWithoutTitle = new Map<string, Location>();
  const useTitleStrategy = options.strategy === 'title';
  const ignoredSeparators: string[] = Array.isArray(options.ignoreSeparators)
    ? options.ignoreSeparators
    : ['-', '_', '.'];
  let rootSourceRef: string;

  const typeNames: string[] = [];
  if (options.schemas !== 'off') {
    typeNames.push(TYPE_NAME_SCHEMA);
  }
  if (options.parameters !== 'off') {
    typeNames.push(TYPE_NAME_PARAMETER);
  }
  if (options.responses !== 'off') {
    typeNames.push(TYPE_NAME_RESPONSE);
  }
  if (options.requestBodies !== 'off') {
    typeNames.push(TYPE_NAME_REQUEST_BODY);
  }

  const rule: Oas3Visitor = {
    ref: {
      leave(ref: OasRef, { type, resolve, location }: UserContext) {
        const typeName = type.name;
        if (typeNames.includes(typeName)) {
          const resolvedRef = resolve(ref);
          if (!resolvedRef.location) return;

          const target = effectiveRefTarget(resolvedRef);

          // Bundling keeps a `$defs` or `definitions` schema of the root document in place.
          const targetParentKey = parsePointer(target.location.pointer).at(-2);
          if (
            (targetParentKey === '$defs' || targetParentKey === 'definitions') &&
            target.location.source.absoluteRef === rootSourceRef &&
            location.source.absoluteRef === rootSourceRef
          ) {
            return;
          }

          if (usesTitleStrategy(typeName, target.location, location)) {
            const { title, name } = componentNameFromTitle(target.node);
            if (title) {
              addFoundComponent(typeName, name, target.location, target.location.child('title'));
              return;
            }
            schemasWithoutTitle.set(target.location.absolutePointer.toString(), target.location);
            addComponentFromAbsoluteLocation(typeName, target.location);
            return;
          }

          addComponentFromAbsoluteLocation(typeName, resolvedRef.location);
        }
      },
    },
    Root: {
      enter(_: AnyOas3Definition, { location }: UserContext) {
        rootSourceRef = location.source.absoluteRef;
      },
      leave(root: AnyOas3Definition, ctx: UserContext) {
        components.forEach((entry, key, _) => {
          if (entry.size > 1) {
            const optionComponentName = getOptionComponentNameForTypeName(key.split('/')[0]);
            const componentSeverity = optionComponentName ? options[optionComponentName] : null;
            for (const [absolutePointer, { name, location }] of entry) {
              const definitions = Array.from(entry.keys())
                .filter((v) => v !== absolutePointer)
                .map((v) => `- ${v}`)
                .join('\n');
              const problem: Problem = {
                message: `Component '${optionComponentName}/${name}' is not unique. It is also defined at:\n${definitions}`,
                location: location,
                reference: 'https://redocly.com/docs/cli/rules/oas/component-name-unique',
              };
              if (componentSeverity) {
                problem.forceSeverity = componentSeverity;
              }
              ctx.report(problem);
            }
          }
        });

        for (const location of schemasWithoutTitle.values()) {
          const problem: Problem = {
            message:
              'Schema must define a `title` when using `strategy: title`. Bundling fails without it.',
            location,
            reference: 'https://redocly.com/docs/cli/rules/oas/component-name-unique',
          };
          if (options.schemas) {
            problem.forceSeverity = options.schemas;
          }
          ctx.report(problem);
        }
      },
    },
  };

  if (options.schemas != 'off') {
    rule.NamedSchemas = {
      // Schemas under `$defs` or `definitions` are not components.
      skip: (_, key) => key === '$defs' || key === 'definitions',
      Schema(_: Oas3Schema | Oas3_1Schema, { location, key, parentLocations }: UserContext) {
        if (usesTitleStrategy(TYPE_NAME_SCHEMA, location)) {
          addFoundComponent(TYPE_NAME_SCHEMA, String(key), parentLocations.NamedSchemas.child(key));
          return;
        }
        addComponentFromAbsoluteLocation(TYPE_NAME_SCHEMA, location);
      },
    };
  }

  if (options.responses != 'off') {
    rule.NamedResponses = {
      Response(_: Oas3Response, { location }: UserContext) {
        addComponentFromAbsoluteLocation(TYPE_NAME_RESPONSE, location);
      },
    };
  }

  if (options.parameters != 'off') {
    rule.NamedParameters = {
      Parameter(_: Oas3Parameter, { location }: UserContext) {
        addComponentFromAbsoluteLocation(TYPE_NAME_PARAMETER, location);
      },
    };
  }

  if (options.requestBodies != 'off') {
    rule.NamedRequestBodies = {
      RequestBody(_: Oas3RequestBody, { location }: UserContext) {
        addComponentFromAbsoluteLocation(TYPE_NAME_REQUEST_BODY, location);
      },
    };
  }

  return rule;

  function getComponentNameFromAbsoluteLocation(absoluteLocation: string): string {
    const componentName = absoluteLocation.split('/').slice(-1)[0];
    if (isSupportedExtension(componentName)) {
      return componentName.slice(0, componentName.lastIndexOf('.'));
    }
    return componentName;
  }

  function addFoundComponent(
    typeName: string,
    componentName: string,
    location: Location,
    reportLocation: Location = location
  ): void {
    let comparedName = componentName;
    for (const separator of ignoredSeparators) {
      comparedName = comparedName.replaceAll(separator, '');
    }
    if (options.ignoreCase) {
      comparedName = comparedName.toLowerCase();
    }
    const key = getKeyForComponent(typeName, comparedName);
    const entry: ComponentsMapValue = components.get(key) ?? new Map();
    const absoluteLocation = location.absolutePointer.toString();
    if (!entry.has(absoluteLocation)) {
      entry.set(absoluteLocation, { name: componentName, location: reportLocation });
    }
    components.set(key, entry);
  }

  function addComponentFromAbsoluteLocation(typeName: string, location: Location): void {
    const componentName = getComponentNameFromAbsoluteLocation(location.absolutePointer.toString());
    addFoundComponent(typeName, componentName, location);
  }

  function usesTitleStrategy(
    typeName: string,
    targetLocation: Location,
    refLocation: Location = targetLocation
  ): boolean {
    return (
      useTitleStrategy &&
      typeName === TYPE_NAME_SCHEMA &&
      (targetLocation.source.absoluteRef !== rootSourceRef ||
        refLocation.source.absoluteRef !== rootSourceRef)
    );
  }
};

function getOptionComponentNameForTypeName(typeName: string): string | null {
  return TYPE_NAME_TO_OPTION_COMPONENT_NAME[typeName] ?? null;
}

function getKeyForComponent(typeName: string, componentName: string): string {
  return `${typeName}/${componentName}`;
}
