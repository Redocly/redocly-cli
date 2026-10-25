import * as fs from 'node:fs';
import * as path from 'node:path';
import * as url from 'node:url';
import type { YAMLNode, LoadOptions } from 'yaml-ast-parser';

import type { ResolveConfig } from './config/types.js';
import { YamlParseError } from './errors/yaml-parse-error.js';
import { isGraphqlRef } from './graphql/detect-graphql.js';
import { parseYaml } from './js-yaml/index.js';
import {
  isRef,
  joinPointer,
  escapePointerFragment,
  parseRef,
  isAbsoluteUrl,
  isAnchor,
  isFileUrl,
  isExternalValue,
  isRefWithSiblings,
  isSchemeUri,
  getSchemaId,
  resolveSchemaId,
  Location,
} from './ref-utils.js';
import { isNamedType, SpecExtension, type NormalizedNodeType } from './types/index.js';
import type { OasRef } from './typings/openapi.js';
import { getOwn } from './utils/get-own.js';
import { isPlainObject } from './utils/is-plain-object.js';
import { isSupportedExtension } from './utils/is-supported-extension.js';
import { makeRefId } from './utils/make-ref-id.js';
import { nextTick } from './utils/next-tick.js';
import { readFileFromUrl } from './utils/read-file-from-url.js';

export type CollectedRefs = Map<string /* absoluteFilePath */, Document>;

export class Source {
  constructor(
    public absoluteRef: string,
    public body: string,
    public mimeType?: string
  ) {}

  #ast: YAMLNode | undefined;
  #lines: string[] | undefined;

  // pass safeLoad as argument to separate it from browser bundle
  getAst(safeLoad: (input: string, options?: LoadOptions | undefined) => YAMLNode) {
    if (this.#ast === undefined) {
      this.#ast = safeLoad(this.body, { filename: this.absoluteRef }) ?? undefined;

      // fix ast representation of file with newlines only
      if (
        this.#ast &&
        this.#ast.kind === 0 && // KIND.scalar = 0
        this.#ast.value === '' &&
        this.#ast.startPosition !== 1
      ) {
        this.#ast.startPosition = 1;
        this.#ast.endPosition = 1;
      }
    }
    return this.#ast;
  }

  getLines() {
    if (this.#lines === undefined) {
      this.#lines = this.body.split(/\r\n|[\n\r]/g);
    }
    return this.#lines;
  }
}

export class ResolveError extends Error {
  constructor(public originalError: Error) {
    super(originalError.message);
    // Set the prototype explicitly.
    Object.setPrototypeOf(this, ResolveError.prototype);
  }
}

export type Document<T = unknown> = {
  source: Source;
  parsed: T;
};

export function makeDocumentFromString<T = unknown>(
  sourceString: string,
  absoluteRef: string
): Document<T> {
  const source = new Source(absoluteRef, sourceString);
  // GraphQL SDL is not YAML/JSON: keep the raw body for the GraphQL engine.
  if (isGraphqlRef(absoluteRef)) {
    return { source, parsed: sourceString as T };
  }
  try {
    return {
      source,
      parsed: parseYaml(sourceString, { filename: absoluteRef }) as T,
    };
  } catch (e) {
    throw new YamlParseError(e, source);
  }
}

export class BaseResolver {
  cache: Map<string, Promise<Document | ResolveError>> = new Map();
  // Local files that overlays add to a remote API description. Any other `file:` URL is followed
  // only from a local document, so a remote description can't read the user's files.
  overlayFiles: Set<string> = new Set();

  constructor(protected config: ResolveConfig = { http: { headers: [] } }) {}

  getFiles() {
    return new Set(Array.from(this.cache.keys()));
  }

  resolveExternalRef(base: string | null, ref: string): string {
    if (isAbsoluteUrl(ref)) {
      return ref;
    }

    if (base && isAbsoluteUrl(base)) {
      return new URL(ref, base).href;
    }

    return path.resolve(base ? path.dirname(base) : process.cwd(), ref);
  }

  async loadExternalRef(absoluteRef: string): Promise<Source> {
    try {
      if (isAbsoluteUrl(absoluteRef) && !isFileUrl(absoluteRef)) {
        const { body, mimeType } = await readFileFromUrl(absoluteRef, this.config.http);
        return new Source(absoluteRef, body, mimeType);
      } else {
        const filePath = isFileUrl(absoluteRef) ? url.fileURLToPath(absoluteRef) : absoluteRef;
        if (fs.lstatSync(filePath).isDirectory()) {
          throw new Error(`Expected a file but received a folder at ${filePath}.`);
        }
        const content = await fs.promises.readFile(filePath, 'utf-8');
        // In some cases file have \r\n line delimeters like on windows, we should skip it.
        return new Source(absoluteRef, content.replace(/\r\n/g, '\n'));
      }
    } catch (error) {
      error.message = error.message.replace(', lstat', '');
      throw new ResolveError(error);
    }
  }

  parseDocument(source: Source, isRoot: boolean = false): Document {
    // GraphQL SDL is not YAML/JSON: keep the raw body for the GraphQL engine.
    if (isGraphqlRef(source.absoluteRef)) {
      return { source, parsed: source.body };
    }

    const filename = isAbsoluteUrl(source.absoluteRef)
      ? new URL(source.absoluteRef).pathname
      : source.absoluteRef;

    if (
      !isSupportedExtension(filename) &&
      !source.mimeType?.match(/(json|yaml|openapi)/) &&
      !isRoot // always parse root
    ) {
      return { source, parsed: source.body };
    }

    try {
      return {
        source,
        parsed: parseYaml(source.body, { filename: source.absoluteRef }),
      };
    } catch (e) {
      throw new YamlParseError(e, source);
    }
  }

  async resolveDocument<T = unknown>(
    base: string | null,
    ref: string,
    isRoot: boolean = false
  ): Promise<Document<T> | ResolveError | YamlParseError> {
    const absoluteRef = this.resolveExternalRef(base, ref);

    if (
      isFileUrl(absoluteRef) &&
      base !== null &&
      isAbsoluteUrl(base) &&
      !isFileUrl(base) &&
      !this.overlayFiles.has(absoluteRef)
    ) {
      throw new ResolveError(
        new Error(`A remote document can't reference ${absoluteRef}, which is a local file.`)
      );
    }

    const cachedDocument = this.cache.get(absoluteRef) as Document<T> | ResolveError | undefined;
    if (cachedDocument) {
      return cachedDocument;
    }

    const doc = this.loadExternalRef(absoluteRef).then((source) => {
      return this.parseDocument(source, isRoot) as Document<T>;
    });

    this.cache.set(absoluteRef, doc);

    return doc;
  }
}

// A $ref with sibling keys the resolution chased through on the way to the chain end.
export type ResolvedRefChainHop = {
  node: unknown;
  document: Document;
  location: Location;
  baseUri?: string;
};

export type ResolvedRef =
  | {
      resolved: false;
      isRemote: boolean;
      nodePointer?: string;
      document?: Document;
      source?: Source;
      error?: ResolveError | YamlParseError;
      node?: any;
      chain?: undefined;
      baseUri?: undefined;
    }
  | {
      resolved: true;
      node: any;
      document: Document;
      nodePointer: string;
      isRemote: boolean;
      error?: undefined;
      chain?: ResolvedRefChainHop[];
      baseUri?: string;
    };

export type ResolvedRefMap = Map<string, ResolvedRef>;

type SchemaResource = {
  baseUri: string;
  node: Record<string, unknown>;
  document: Document;
  nodePointer: string;
};

const NON_SCHEMA_DATA_KEYS = new Set([
  'example',
  'examples',
  'default',
  'const',
  'enum',
  'value',
  'dataValue',
]);
const SCHEMA_MAP_KEYS = new Set([
  'properties',
  'patternProperties',
  'schemas',
  '$defs',
  'definitions',
  'dependentSchemas',
]);

type RefFrame = {
  prev: RefFrame | null;
  node: unknown;
};

function pushRef(head: RefFrame, node: unknown): RefFrame {
  return {
    prev: head,
    node,
  };
}

function hasRef(head: RefFrame | null, node: unknown): boolean {
  while (head) {
    if (head.node === node) {
      return true;
    }
    head = head.prev;
  }
  return false;
}

const unknownType = { name: 'unknown', properties: {} };
const resolvableScalarType = { name: 'scalar', properties: {} };

export async function resolveDocument(opts: {
  rootDocument: Document;
  externalRefResolver: BaseResolver;
  rootType: NormalizedNodeType;
}): Promise<ResolvedRefMap> {
  const { rootDocument, externalRefResolver, rootType } = opts;
  const resolvedRefMap: ResolvedRefMap = new Map();
  // Nodes are compared by identity, not by pointer: dereferencing turns a recursive schema into a
  // circular object, and the pointer of such a node is different on every lap.
  const seenNodes = new Map<string, Set<unknown>>(); // key format "${type}::${absoluteRef}"
  const schemaResources = new Map<string, SchemaResource>();
  const indexedDocuments = new Set<Document>();
  const nodeBaseUris = new WeakMap<object, string>();

  const resolvePromises: Array<Promise<void>> = [];
  resolveRefsInParallel(rootDocument.parsed, rootDocument, '#/', rootType);

  let resolved;
  do {
    resolved = await Promise.all(resolvePromises);
  } while (resolvePromises.length !== resolved.length);

  return resolvedRefMap;

  function indexDocumentSchemaResources(document: Document) {
    if (indexedDocuments.has(document)) {
      return;
    }
    indexedDocuments.add(document);
    const seenObjects = new WeakSet<object>();
    collectResources(document.parsed, '#/', document.source.absoluteRef, false);

    function collectResources(
      node: unknown,
      pointer: string,
      currentBaseUri: string,
      inSchemaMap: boolean
    ) {
      if (!isPlainObject(node) && !Array.isArray(node)) {
        return;
      }

      if (seenObjects.has(node)) {
        return;
      }
      seenObjects.add(node);

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          collectResources(node[i], joinPointer(pointer, i), currentBaseUri, false);
        }
        return;
      }

      if (!inSchemaMap) {
        const schemaId = getSchemaId(node);
        if (schemaId) {
          currentBaseUri = resolveSchemaId(currentBaseUri, schemaId);
          if (!schemaResources.has(currentBaseUri)) {
            schemaResources.set(currentBaseUri, {
              baseUri: currentBaseUri,
              node,
              document,
              nodePointer: pointer,
            });
          }
        }

        if (currentBaseUri !== document.source.absoluteRef) {
          nodeBaseUris.set(node, currentBaseUri);
        }
      }

      for (const [key, value] of Object.entries(node)) {
        if (!inSchemaMap && NON_SCHEMA_DATA_KEYS.has(key)) {
          continue;
        }
        collectResources(
          value,
          joinPointer(pointer, escapePointerFragment(key)),
          currentBaseUri,
          !inSchemaMap && SCHEMA_MAP_KEYS.has(key)
        );
      }
    }
  }

  function resolveRefsInParallel(
    rootNode: unknown,
    rootNodeDocument: Document,
    rootNodePointer: string,
    type: NormalizedNodeType,
    initialBaseUri?: string
  ) {
    indexDocumentSchemaResources(rootNodeDocument);
    const rootNodeDocAbsoluteRef = rootNodeDocument.source.absoluteRef;
    const anchorRefsMap: Map<string, unknown> = new Map();
    const activeNodes = new WeakSet<object>();
    const rootBaseUri =
      (isPlainObject(rootNode) && nodeBaseUris.get(rootNode)) ||
      initialBaseUri ||
      rootNodeDocAbsoluteRef;

    walk(rootNode, type, rootNodeDocAbsoluteRef + rootNodePointer, rootBaseUri);

    // oxlint-disable-next-line sonarjs/cognitive-complexity
    function walk(
      node: unknown,
      type: NormalizedNodeType,
      nodeAbsoluteRef: string,
      currentBaseUri: string
    ) {
      if (!isPlainObject(node) && !Array.isArray(node)) {
        return;
      }

      if (activeNodes.has(node)) {
        return;
      }

      const seenNodesKey = `${type.name}::${rootNodeDocAbsoluteRef}`;
      let seenNodesOfType = seenNodes.get(seenNodesKey);
      if (!seenNodesOfType) {
        seenNodesOfType = new Set();
        seenNodes.set(seenNodesKey, seenNodesOfType);
      }
      if (seenNodesOfType.has(node)) {
        return;
      }

      seenNodesOfType.add(node);
      activeNodes.add(node);

      if (Array.isArray(node)) {
        const itemsType = type.items;
        // we continue resolving unknown types, but stop early on known scalars
        if (itemsType === undefined && type !== unknownType && type !== SpecExtension) {
          activeNodes.delete(node);
          return;
        }
        const isTypeAFunction = typeof itemsType === 'function';
        for (let i = 0; i < node.length; i++) {
          let itemType = isTypeAFunction
            ? itemsType(node[i], joinPointer(nodeAbsoluteRef, i))
            : itemsType;
          // we continue resolving unknown types, but stop early on known scalars
          if (itemType === undefined && type !== unknownType && type !== SpecExtension) {
            continue;
          }

          const value = itemType?.directResolveAs ? { $ref: node[i] } : node[i];
          itemType = itemType?.directResolveAs || itemType;

          walk(
            value,
            isNamedType(itemType) ? itemType : unknownType,
            joinPointer(nodeAbsoluteRef, i),
            currentBaseUri
          );
        }
        activeNodes.delete(node);
        return;
      }

      if (type.name === 'Schema' || type.name === 'Root' || type === unknownType) {
        const indexedBaseUri = nodeBaseUris.get(node);
        if (indexedBaseUri) {
          currentBaseUri = indexedBaseUri;
        } else {
          const schemaId = getSchemaId(node);
          if (schemaId) {
            currentBaseUri = resolveSchemaId(currentBaseUri, schemaId);
          }
        }
      }

      const anchor = node.$anchor;
      if (anchor) {
        anchorRefsMap.set(`#${anchor}`, node);
      }

      for (const propName of Object.keys(node)) {
        let propValue = node[propName];
        let propType = getOwn(type.properties, propName);
        const isExtensionKey =
          type.extensionsPrefix !== undefined && propName.startsWith(type.extensionsPrefix);

        // extensions are not additional properties — only regular undeclared keys take the catch-all type
        if (propType === undefined && !isExtensionKey) {
          propType = type.additionalProperties;
        }
        // a function type picks the concrete type from the value; runs after the fallback because additionalProperties can be a function too
        if (typeof propType === 'function') propType = propType(propValue, propName);
        // an undeclared extension key resolves as SpecExtension so $refs inside it are followed
        if (isExtensionKey && propType === undefined) propType = SpecExtension;
        if (propType === undefined) propType = unknownType;

        if (!isNamedType(propType) && propType?.directResolveAs) {
          propType = propType.directResolveAs;
          propValue = { $ref: propValue };
        }

        if (propType && propType.name === undefined && propType.resolvable !== false) {
          propType = resolvableScalarType;
        }

        if (!isNamedType(propType) || !(isPlainObject(propValue) || Array.isArray(propValue))) {
          continue;
        }

        walk(
          propValue,
          propType,
          joinPointer(nodeAbsoluteRef, escapePointerFragment(propName)),
          currentBaseUri
        );
      }

      if (isRef(node)) {
        const promise = followRef(
          rootNodeDocument,
          node,
          {
            prev: null,
            node,
          },
          currentBaseUri
        ).then((resolvedRef) => {
          if (resolvedRef.resolved) {
            resolveRefsInParallel(
              resolvedRef.node,
              resolvedRef.document,
              resolvedRef.nodePointer!,
              type,
              resolvedRef.baseUri
            );
            // chain hops carry sibling keys that can contain refs of their own
            for (const chainHop of resolvedRef.chain ?? []) {
              resolveRefsInParallel(
                chainHop.node,
                chainHop.document,
                chainHop.location.pointer,
                type,
                chainHop.baseUri
              );
            }
          }
        });
        resolvePromises.push(promise);
      }

      // handle example.externalValue as reference
      if (isExternalValue(node)) {
        const promise = followRef(
          rootNodeDocument,
          { $ref: node.externalValue },
          {
            prev: null,
            node,
          },
          currentBaseUri
        ).then((resolvedRef) => {
          if (resolvedRef.resolved) {
            resolveRefsInParallel(
              resolvedRef.node,
              resolvedRef.document,
              resolvedRef.nodePointer,
              type,
              resolvedRef.baseUri
            );
          }
        });
        resolvePromises.push(promise);
      }

      activeNodes.delete(node);
    }

    // oxlint-disable-next-line sonarjs/cognitive-complexity
    async function followRef(
      document: Document,
      ref: OasRef,
      refStack: RefFrame,
      baseUri: string = document.source.absoluteRef
    ): Promise<ResolvedRef> {
      if (hasRef(refStack.prev, ref)) {
        throw new Error('Self-referencing circular pointer');
      }

      if (isAnchor(ref.$ref)) {
        // Wait for all anchors in the document to be collected firstly.
        await nextTick();
        const targetNode = anchorRefsMap.get(ref.$ref);
        const resolvedRef: ResolvedRef = {
          resolved: true,
          isRemote: false,
          node: targetNode,
          document,
          nodePointer: ref.$ref,
          baseUri: (isPlainObject(targetNode) && nodeBaseUris.get(targetNode)) || baseUri,
        };
        const refId = makeRefId(baseUri, ref.$ref);
        resolvedRefMap.set(refId, resolvedRef);
        return resolvedRef;
      }

      const { uri, pointer } = parseRef(ref.$ref);
      let resolvedTargetUri: string;
      try {
        resolvedTargetUri =
          uri !== null
            ? isSchemeUri(uri) && !isAbsoluteUrl(uri)
              ? uri
              : externalRefResolver.resolveExternalRef(baseUri, uri)
            : baseUri;
      } catch (error) {
        const resolvedRef = {
          resolved: false as const,
          isRemote: true,
          document: undefined,
          error,
        };
        const refId = makeRefId(baseUri, ref.$ref);
        resolvedRefMap.set(refId, resolvedRef);
        return resolvedRef;
      }

      let embeddedResource =
        uri !== null
          ? schemaResources.get(resolvedTargetUri)
          : baseUri !== document.source.absoluteRef
            ? schemaResources.get(baseUri)
            : undefined;

      if (
        uri === null &&
        embeddedResource &&
        embeddedResource.nodePointer !== '#/' &&
        pointer.length > 0 &&
        pointer[0] !== '$defs' &&
        embeddedResource.node[pointer[0]] === undefined &&
        isPlainObject(document.parsed) &&
        document.parsed[pointer[0]] !== undefined
      ) {
        embeddedResource = undefined;
      }

      const isRemote = embeddedResource
        ? embeddedResource.document.source !== document.source
        : uri !== null && resolvedTargetUri !== document.source.absoluteRef;

      let targetDoc: Document;
      try {
        if (embeddedResource) {
          targetDoc = embeddedResource.document;
        } else if (isRemote) {
          targetDoc = (await externalRefResolver.resolveDocument(baseUri, uri!)) as Document;
          indexDocumentSchemaResources(targetDoc);
          embeddedResource = schemaResources.get(resolvedTargetUri);
        } else {
          targetDoc = document;
        }
      } catch (error) {
        const resolvedRef = {
          resolved: false as const,
          isRemote,
          document: undefined,
          error: error,
        };
        const refId = makeRefId(baseUri, ref.$ref);
        resolvedRefMap.set(refId, resolvedRef);
        return resolvedRef;
      }

      let resolvedRef: ResolvedRef = {
        resolved: true,
        document: targetDoc,
        isRemote,
        node: embeddedResource ? embeddedResource.node : document.parsed,
        nodePointer: embeddedResource ? embeddedResource.nodePointer : '#/',
      };

      let target = embeddedResource ? embeddedResource.node : targetDoc.parsed;
      let targetBaseUri = embeddedResource
        ? embeddedResource.baseUri
        : (isPlainObject(target) && nodeBaseUris.get(target)) || targetDoc.source.absoluteRef;

      const segments = pointer;
      for (const segment of segments) {
        if (isPlainObject(target) && target[segment] !== undefined) {
          target = target[segment];
          resolvedRef.nodePointer = joinPointer(
            resolvedRef.nodePointer!,
            escapePointerFragment(segment)
          );
          if (isPlainObject(target)) {
            targetBaseUri = nodeBaseUris.get(target) || targetBaseUri;
          }
        } else if (Array.isArray(target) && target[+segment] !== undefined) {
          target = target[+segment];
          resolvedRef.nodePointer = joinPointer(
            resolvedRef.nodePointer!,
            escapePointerFragment(segment)
          );
          if (isPlainObject(target)) {
            targetBaseUri = nodeBaseUris.get(target) || targetBaseUri;
          }
        } else if (isRef(target)) {
          resolvedRef = await followRef(
            targetDoc,
            target,
            pushRef(refStack, target),
            targetBaseUri
          );
          // a chain collected while traversing into a ref does not belong to the outer ref
          resolvedRef.chain = undefined;
          targetDoc = resolvedRef.document || targetDoc;
          targetBaseUri = resolvedRef.baseUri || targetDoc.source.absoluteRef;

          if (isPlainObject(resolvedRef.node)) {
            target = resolvedRef.node[segment];
            resolvedRef.nodePointer = joinPointer(
              resolvedRef.nodePointer!,
              escapePointerFragment(segment)
            );
            if (isPlainObject(target)) {
              targetBaseUri = nodeBaseUris.get(target) || targetBaseUri;
            }
          } else if (Array.isArray(resolvedRef.node)) {
            target = resolvedRef.node[+segment];
            resolvedRef.nodePointer = joinPointer(
              resolvedRef.nodePointer!,
              escapePointerFragment(segment)
            );
            if (isPlainObject(target)) {
              targetBaseUri = nodeBaseUris.get(target) || targetBaseUri;
            }
          } else {
            target = undefined;
            break;
          }
        } else {
          target = undefined;
          break;
        }
      }

      resolvedRef.node = target;
      resolvedRef.document = targetDoc;
      resolvedRef.baseUri = targetBaseUri;
      const refId = makeRefId(baseUri, ref.$ref);
      if (resolvedRef.document && isRef(target)) {
        // a $ref with sibling keys is a composition, not an alias — record it as a chain hop
        const chainHop: ResolvedRefChainHop | undefined = isRefWithSiblings(target)
          ? {
              node: target,
              document: resolvedRef.document,
              location: new Location(resolvedRef.document.source, resolvedRef.nodePointer!),
              baseUri: targetBaseUri,
            }
          : undefined;
        resolvedRef = await followRef(
          resolvedRef.document,
          target,
          pushRef(refStack, target),
          targetBaseUri
        );
        if (chainHop && resolvedRef.resolved) {
          // rebuilt, not mutated: the chain array is shared with the inner recursion's map entry
          resolvedRef = { ...resolvedRef, chain: [chainHop, ...(resolvedRef.chain ?? [])] };
        }
      }
      resolvedRefMap.set(refId, resolvedRef);
      return { ...resolvedRef };
    }
  }
}
