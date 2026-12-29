import { type RuleSeverity } from '../config/types.js';
import { type SpecMajorVersion } from '../oas-types.js';
import {
  isAbsoluteUrl,
  isFileUrl,
  replaceRef,
  isExternalValue,
  isRef,
  pointerBaseName,
  refBaseName,
  type Location,
  isMappingRef,
} from '../ref-utils.js';
import { type ResolvedRefMap, type Document } from '../resolve.js';
import { reportUnresolvedRef } from '../rules/common/no-unresolved-refs.js';
import { resolveSecuritySchemeUri } from '../rules/utils.js';
import { SECURITY_SCHEME_TYPES } from '../types/oas3_1.js';
import {
  type OasRef,
  type Oas3Discriminator,
  type Oas3Example,
  type Oas3SecurityRequirement,
} from '../typings/openapi.js';
import { componentNameFromTitle } from '../utils/component-name-from-title.js';
import { dequal } from '../utils/dequal.js';
import { effectiveRefTarget } from '../utils/effective-ref-target.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { makeRefId } from '../utils/make-ref-id.js';
import { type Oas3Visitor, type Oas2Visitor } from '../visitors.js';
import { type UserContext, type ResolveResult, type NonUndefined, type Problem } from '../walk.js';
import { type ComponentNamesStrategy } from './bundle-document.js';

type ComponentTarget = { node: unknown; location: Location };
type ComponentsGroup = Record<string, unknown>;

function containsNode(tree: unknown, node: unknown, seenNodes = new Set<unknown>()): boolean {
  if (tree === node) return true;
  if (!(isPlainObject(tree) || Array.isArray(tree)) || seenNodes.has(tree)) return false;
  seenNodes.add(tree);
  return Object.values(tree).some((child) => containsNode(child, node, seenNodes));
}

export function mapTypeToComponent(typeName: string, version: SpecMajorVersion) {
  switch (version) {
    case 'oas3':
      switch (typeName) {
        case 'Schema':
          return 'schemas';
        case 'Parameter':
          return 'parameters';
        case 'Response':
          return 'responses';
        case 'Example':
          return 'examples';
        case 'RequestBody':
          return 'requestBodies';
        case 'Header':
          return 'headers';
        case 'SecuritySchema':
          return 'securitySchemes';
        case 'Link':
          return 'links';
        case 'Callback':
          return 'callbacks';
        default:
          return null;
      }
    case 'oas2':
      switch (typeName) {
        case 'Schema':
          return 'definitions';
        case 'Parameter':
          return 'parameters';
        case 'Response':
          return 'responses';
        default:
          return null;
      }
    case 'async2':
      switch (typeName) {
        case 'Schema':
          return 'schemas';
        case 'Parameter':
          return 'parameters';
        default:
          return null;
      }
    case 'async3':
      switch (typeName) {
        case 'Schema':
          return 'schemas';
        case 'Parameter':
          return 'parameters';
        default:
          return null;
      }
    case 'arazzo1':
      switch (typeName) {
        case 'Root.workflows_items.parameters_items':
        case 'Root.workflows_items.steps_items.parameters_items':
          return 'parameters';
        default:
          return null;
      }
    case 'overlay1':
      switch (typeName) {
        default:
          return null;
      }
    case 'openrpc1':
      switch (typeName) {
        case 'ContentDescriptor':
          return 'contentDescriptors';
        case 'Schema':
          return 'schemas';
        case 'Example':
          return 'examples';
        case 'Link':
          return 'links';
        case 'ErrorObject':
          return 'errors';
        case 'ExamplePairing':
          return 'examplePairingObjects';
        case 'Tag':
          return 'tags';
        default:
          return null;
      }
    case 'graphql': // graphql is never bundled/$ref-resolved
    default:
      return null;
  }
}

function containsRefOrCycle(node: unknown, ancestors: unknown[] = []): boolean {
  if (isRef(node) || ancestors.includes(node)) return true;
  if (!isPlainObject(node) && !Array.isArray(node)) return false;
  return Object.values(node).some((child) => containsRefOrCycle(child, [...ancestors, node]));
}

export function makeBundleVisitor({
  version,
  dereference,
  rootDocument,
  resolvedRefMap,
  keepUrlRefs,
  identifiedSchemas,
  componentRenamingConflicts = 'warn',
  componentNamesStrategy = 'basename',
}: {
  version: SpecMajorVersion;
  dereference: boolean;
  rootDocument: Document;
  resolvedRefMap: ResolvedRefMap;
  keepUrlRefs: boolean;
  identifiedSchemas: Set<Record<string, unknown>>;
  componentRenamingConflicts?: RuleSeverity;
  componentNamesStrategy?: ComponentNamesStrategy;
}) {
  let components: Record<string, ComponentsGroup>;
  let rootLocation: Location;

  const firstSchemaLocationByName = new Map<string, Location>();
  const componentRefByNode = new Map<unknown, string>();
  const circularRefs: Array<{ node: OasRef; target: ComponentTarget; ctx: UserContext }> = [];
  const rootSecuritySchemeNames = new Map<string, string>();
  // The schemas of a plain bundle that have an `$id`, and the schemas inside them.
  const schemasWithId = new Set<Record<string, unknown>>();

  // A dereferenced bundle loses every `$id` and `$anchor`, and a plain one loses those of a schema with an `$id`.
  const leaveSchema = (schema: unknown, ctx: UserContext) => {
    if (!isPlainObject(schema)) return;
    if (dereference) {
      if ('$id' in schema || '$anchor' in schema) {
        identifiedSchemas.add(schema);
      }
    } else if (ctx.location.schemaId !== undefined) {
      schemasWithId.add(schema);
    }
  };

  const schemaComponentType = mapTypeToComponent('Schema', version)!;

  const visitor: Oas3Visitor | Oas2Visitor = {
    ref: {
      leave(node, ctx, resolved) {
        // The `Schema` visitor gets the target of a `$ref`, and not the schema that holds the `$ref`.
        if (ctx.type.name === 'Schema') {
          leaveSchema(node, ctx);
        }

        if (!resolved.location || resolved.node === undefined) {
          reportUnresolvedRef(resolved, ctx.report, ctx.location);
          return;
        }

        const target = effectiveRefTarget(resolved);

        if (
          target.location.source === rootDocument.source &&
          target.location.source === ctx.location.source &&
          !dereference &&
          // A scalar $ref is not a reference per spec, so copy it unless the copy contains itself.
          (ctx.type.name !== 'scalar' || containsNode(target.node, node))
        ) {
          // Normalize explicit self-file refs (api.yaml#/x -> #/x). Already-internal refs
          // stay as authored: rewriting them would collapse $ref chains, and AsyncAPI 3
          // operation messages must point to channel messages, not to components.
          // A `$ref` in a schema with an `$id` gets the pointer of its target, because the bundle has no `$id`.
          if (!node.$ref.startsWith('#') || ctx.location.schemaId !== undefined) {
            node.$ref = target.location.pointer;
            resolveBundledComponent(node, resolved, ctx);
          }

          return;
        }

        // A `file:` URL is a local file, so it is bundled even when URL references are kept.
        // So is a URL that is the `$id` of a schema of the same file.
        if (
          keepUrlRefs &&
          isAbsoluteUrl(node.$ref) &&
          !isFileUrl(node.$ref) &&
          target.location.source !== ctx.location.source
        ) {
          return;
        }

        const componentType = mapTypeToComponent(ctx.type.name, version);

        // A $ref that its target contains gets the $ref of the component that the target is saved to,
        // or a copy of the target when no component holds it.
        if (!componentType && !dereference && containsNode(target.node, node)) {
          circularRefs.push({ node, target, ctx });
          return;
        }

        if (!componentType) {
          replaceRef(node, target, ctx);
        } else {
          if (dereference) {
            saveComponent(componentType, target, ctx);
            replaceRef(node, target, ctx);
          } else {
            node.$ref = saveComponent(componentType, target, ctx);
            resolveBundledComponent(node, resolved, ctx);
          }
        }

        // The copy that replaces the `$ref` has the identifiers of its target.
        if (dereference && ctx.type.name === 'Schema') {
          leaveSchema(node, ctx);
        }
      },
    },
    Schema: { leave: leaveSchema },
    Example: {
      leave(node: any, ctx: UserContext) {
        if (isExternalValue(node) && node.value === undefined) {
          const resolved = ctx.resolve({ $ref: node.externalValue });

          if (!resolved.location || resolved.node === undefined) {
            reportUnresolvedRef(resolved, ctx.report, ctx.location);
            return;
          }

          if (keepUrlRefs && isAbsoluteUrl(node.externalValue)) {
            return;
          }

          node.value = ctx.resolve({ $ref: node.externalValue }).node;
          delete (node as Oas3Example).externalValue;
        }
      },
    },
    Root: {
      enter(root: any, ctx: UserContext) {
        rootLocation = ctx.location;
        if (version === 'oas3') {
          components = root.components = root.components || {};
          for (const [name, scheme] of Object.entries(components.securitySchemes ?? {})) {
            const schemeLocation = isRef(scheme)
              ? ctx.resolve(scheme).location
              : ctx.location.child(['components', 'securitySchemes', name]);
            // the name of the scheme itself takes priority over the name of a $ref to it
            if (
              schemeLocation &&
              (!isRef(scheme) || !rootSecuritySchemeNames.has(schemeLocation.absolutePointer))
            ) {
              rootSecuritySchemeNames.set(schemeLocation.absolutePointer, name);
            }
          }
        } else if (version === 'oas2') {
          components = root;
        } else if (version === 'async2') {
          components = root.components = root.components || {};
        } else if (version === 'async3') {
          components = root.components = root.components || {};
        } else if (version === 'arazzo1') {
          components = root.components = root.components || {};
        } else if (version === 'openrpc1') {
          components = root.components = root.components || {};
        }
      },
      leave() {
        for (const { node, target, ctx } of circularRefs) {
          const componentRef = componentRefByNode.get(target.node);
          if (componentRef) {
            node.$ref = componentRef;
          } else {
            replaceRef(node, target, ctx);
          }
        }
        // Every `$ref` in these schemas is a pointer now, so a reader that does not support `$id`
        // finds the same targets. The `$id` stays until here, because the `$ref`s resolve against it.
        for (const schema of schemasWithId) {
          delete schema.$id;
          delete schema.$anchor;
        }
      },
    },
  };

  if (version === 'oas3') {
    visitor.Discriminator = {
      leave(discriminator: Oas3Discriminator, ctx: UserContext) {
        if (
          typeof discriminator.defaultMapping !== 'string' ||
          !isMappingRef(discriminator.defaultMapping)
        ) {
          return;
        }

        const resolved = ctx.resolve({ $ref: discriminator.defaultMapping });
        if (!resolved.location || resolved.node === undefined) {
          reportUnresolvedRef(resolved, ctx.report, ctx.location.child('defaultMapping'));
          return;
        }

        discriminator.defaultMapping = saveComponent(
          schemaComponentType,
          effectiveRefTarget(resolved),
          ctx
        );
      },
      DiscriminatorMapping: {
        leave(mapping, ctx) {
          for (const name of Object.keys(mapping)) {
            const $ref = mapping[name];
            if (!isMappingRef($ref)) {
              continue;
            }
            const resolved = ctx.resolve({ $ref });
            if (!resolved.location || resolved.node === undefined) {
              reportUnresolvedRef(resolved, ctx.report, ctx.location.child(name));
              return;
            }

            mapping[name] = saveComponent(schemaComponentType, effectiveRefTarget(resolved), ctx);
          }
        },
      },
    };

    visitor.SecurityRequirement = {
      leave(requirement: Oas3SecurityRequirement, ctx: UserContext) {
        if (!isPlainObject(requirement)) return;

        for (const [name, scopes] of Object.entries(requirement)) {
          delete requirement[name];
          requirement[bundledSecuritySchemeName(name, ctx)] = scopes;
        }
      },
    };
  }

  function bundledSecuritySchemeName(name: string, ctx: UserContext): string {
    // a name that is identical to a component name is the component name
    if (components.securitySchemes?.[name] !== undefined) return name;
    if (keepUrlRefs && isAbsoluteUrl(name) && !isFileUrl(name)) return name;

    const scheme = resolveSecuritySchemeUri(name, ctx);
    if (!scheme) return name;

    const rootName = rootSecuritySchemeNames.get(scheme.location.absolutePointer);
    if (rootName !== undefined) return rootName;
    // a target that is not a security scheme, such as a schema, is not copied to the components
    if (!SECURITY_SCHEME_TYPES.includes(scheme.node.type)) return name;
    // the references inside the scheme are relative to its file and are not bundled with it
    if (containsRefOrCycle(scheme.node)) {
      ctx.report({
        message: `The security scheme \`${name}\` is not bundled, because it contains a $ref or a circular reference, so the security requirement keeps the URI. To bundle the security scheme, add it to \`components.securitySchemes\` of the root file.`,
        location: ctx.location.child([name]).key(),
        forceSeverity: 'warn',
      });
      return name;
    }

    return pointerBaseName(saveComponent('securitySchemes', scheme, ctx));
  }

  // Registers the rewritten pointer in the map with the same resolution the original ref had.
  function resolveBundledComponent(
    node: OasRef,
    resolved: ResolveResult<NonUndefined>,
    ctx: UserContext
  ) {
    const resolvedRef = {
      resolved: true as const,
      isRemote: false,
      node: resolved.node,
      chain: resolved.chain,
      document: rootDocument,
      nodePointer: node.$ref,
    };
    resolvedRefMap.set(makeRefId(ctx.location.refBase, node.$ref), resolvedRef);
    // saved components are walked again as part of the bundled document
    resolvedRefMap.set(makeRefId(rootDocument.source.absoluteRef, node.$ref), resolvedRef);
  }

  function saveComponent(componentType: string, target: ComponentTarget, ctx: UserContext) {
    components[componentType] = components[componentType] || {};
    const name = getComponentName(target, componentType, ctx);
    components[componentType][name] = target.node;
    const componentRef =
      version === 'oas2' ? `#/${componentType}/${name}` : `#/components/${componentType}/${name}`;
    componentRefByNode.set(target.node, componentRef);
    return componentRef;
  }

  function isEqualOrEqualRef(node: unknown, target: ComponentTarget, ctx: UserContext) {
    if (isRef(node)) {
      const resolved = ctx.resolve(node, rootLocation.absolutePointer);
      const effectiveLocation = resolved.location && effectiveRefTarget(resolved).location;
      if (effectiveLocation?.absolutePointer === target.location.absolutePointer) {
        return true;
      }
    }

    return dequal(node, target.node);
  }

  function resolveComponentNameFromTitle(
    target: ComponentTarget,
    componentsGroup: ComponentsGroup,
    ctx: UserContext
  ): { key: string; problem?: Problem } {
    const { title, name: key } = componentNameFromTitle(target.node);
    const titleLocation = target.location.child('title');

    if (title === '') {
      return {
        key,
        problem: {
          message: 'Schema must define a `title` when using `--component-names-strategy title`.',
          location: target.location,
          forceSeverity: 'error',
        },
      };
    }

    if (componentsGroup[key] && !isEqualOrEqualRef(componentsGroup[key], target, ctx)) {
      return {
        key,
        problem: {
          message:
            `Title "${title}" maps to component name \`${key}\`, ` +
            `already used by another schema. Rename one of the titles.`,
          location: titleLocation,
          from: firstSchemaLocationByName.get(key),
          forceSeverity: componentRenamingConflicts,
        },
      };
    }
    return { key };
  }

  function componentNameFromBasename(
    target: ComponentTarget,
    componentsGroup: ComponentsGroup,
    ctx: UserContext
  ): { name: string; prevName: string } {
    const prevName =
      pointerBaseName(target.location.pointer) || refBaseName(target.location.source.absoluteRef);
    let name = prevName;
    for (
      let serialId = 2;
      componentsGroup[name] && !isEqualOrEqualRef(componentsGroup[name], target, ctx);
      serialId++
    ) {
      name = `${prevName}-${serialId}`;
    }
    return { name, prevName };
  }

  function getComponentName(target: ComponentTarget, componentType: string, ctx: UserContext) {
    const componentsGroup = components[componentType];

    if (componentNamesStrategy === 'title' && componentType === schemaComponentType) {
      const { key, problem } = resolveComponentNameFromTitle(target, componentsGroup, ctx);
      if (!problem) {
        firstSchemaLocationByName.set(key, target.location.child('title'));
        return key;
      }
      const { name } = componentNameFromBasename(target, componentsGroup, ctx);
      if (!componentsGroup[name]) {
        ctx.report(problem);
        firstSchemaLocationByName.set(name, target.location);
      }
      return name;
    }

    const { name, prevName } = componentNameFromBasename(target, componentsGroup, ctx);
    if (!componentsGroup[name] && prevName !== name) {
      ctx.report({
        message: `Two schemas are referenced with the same name but different content. Renamed ${prevName} to ${name}.`,
        location: ctx.location,
        forceSeverity: componentRenamingConflicts,
      });
    }
    return name;
  }

  return visitor;
}
