import * as fs from 'node:fs';
import * as path from 'node:path';
import * as url from 'node:url';
import type { YAMLNode, LoadOptions } from 'yaml-ast-parser';

import type { ResolveConfig } from './config/types.js';
import { isBrowser } from './env.js';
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
  Location,
} from './ref-utils.js';
import { isNamedType, SpecExtension, type NormalizedNodeType } from './types/index.js';
import type { OasRef } from './typings/openapi.js';
import { getOwn } from './utils/get-own.js';
import { isPlainObject } from './utils/is-plain-object.js';
import { isSupportedExtension } from './utils/is-supported-extension.js';
import { makeRefId } from './utils/make-ref-id.js';
import { checkPathCasing } from './utils/path-casing.js';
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
    if (!(e instanceof Error)) throw e;
    throw new YamlParseError(e, source);
  }
}

export class BaseResolver {
  cache: Map<string, Promise<Document | ResolveError>> = new Map();
  // Local files that overlays add to a remote API description. Any other `file:` URL is followed
  // only from a local document, so a remote description can't read the user's files.
  overlayFiles: Set<string> = new Set();
  #folderEntries: Map<string, string[]> = new Map();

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
      if (!(error instanceof Error)) throw error;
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
      if (!(e instanceof Error)) throw e;
      throw new YamlParseError(e, source);
    }
  }

  async resolveDocument<T = unknown>(
    base: string | null,
    ref: string,
    isRoot: boolean = false
  ): Promise<Document<T> | ResolveError | YamlParseError> {
    const absoluteRef = this.resolveExternalRef(base, ref);

    // The loader reads anything but a remote URL from the disk, such as the Windows path `C:\api.yaml`.
    if (
      (isFileUrl(absoluteRef) || !isAbsoluteUrl(absoluteRef)) &&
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

    const doc = this.#checkPathCasing(base, absoluteRef)
      .then(() => this.loadExternalRef(absoluteRef))
      .then((source) => this.parseDocument(source, isRoot) as Document<T>);

    this.cache.set(absoluteRef, doc);

    return doc;
  }

  // Only a path written in a local file is compared: the root document comes from the caller, and a remote document has URLs.
  async #checkPathCasing(base: string | null, absoluteRef: string) {
    // A browser has no file system to compare with.
    if (isBrowser || base === null || (isAbsoluteUrl(base) && !isFileUrl(base))) return;
    if (isAbsoluteUrl(absoluteRef) && !isFileUrl(absoluteRef)) return;

    const casingError = checkPathCasing(
      isFileUrl(absoluteRef) ? url.fileURLToPath(absoluteRef) : absoluteRef,
      path.dirname(isFileUrl(base) ? url.fileURLToPath(base) : base),
      this.#folderEntries
    );
    if (casingError !== undefined) {
      throw new ResolveError(new Error(casingError));
    }
  }
}

// A $ref with sibling keys the resolution chased through on the way to the chain end.
export type ResolvedRefChainHop = {
  node: unknown;
  document: Document;
  location: Location;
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
      schemaId?: undefined;
    }
  | {
      resolved: true;
      node: any;
      document: Document;
      nodePointer: string;
      isRemote: boolean;
      error?: undefined;
      chain?: ResolvedRefChainHop[];
      // The `$id` of the schema that holds the target, resolved to a URI.
      schemaId?: string;
    };

export type ResolvedRefMap = Map<string, ResolvedRef>;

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

// A schema with an `$id` is a document of its own for the resolver, because a `$ref` in it resolves
// against the `$id`. `file` and `pointer` give the place of the schema, so the pointers stay the ones of the file.
type SchemaResource = Document & { file: Document; pointer: string };

function isSchemaResource(document: Document): document is SchemaResource {
  return 'file' in document;
}

// The node type says where `$id` is a keyword: the Schema type has it since OpenAPI 3.1.
// An empty `$id` and a fragment, such as `#order`, leave the base of the `$ref`s as it is.
function hasSchemaId(
  node: Record<string, unknown>,
  type: NormalizedNodeType
): node is Record<string, unknown> & { $id: string } {
  return (
    type.properties.$id !== undefined &&
    typeof node.$id === 'string' &&
    node.$id !== '' &&
    !node.$id.startsWith('#')
  );
}

function getFile(document: Document) {
  return isSchemaResource(document) ? document.file : document;
}

// A schema with an `$id` is a part of its file, so its pointer is the start of the pointers inside it.
function getRootPointer(document: Document) {
  return isSchemaResource(document) ? document.pointer : '#/';
}

const unknownType = { name: 'unknown', properties: {} };
const resolvableScalarType = { name: 'scalar', properties: {} };

function getPropertyType(type: NormalizedNodeType, propName: string, propValue: unknown) {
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
  return propType === undefined ? unknownType : propType;
}

// Follows a pointer from the root of a file through the node types to the type of the node, if they lead to it.
function getTypeAtPointer(file: Document, fileType: NormalizedNodeType, pointer: string[]) {
  let node = file.parsed;
  let type = fileType;
  for (const segment of pointer) {
    let childType;
    if (Array.isArray(node)) {
      node = node[Number(segment)];
      childType = typeof type.items === 'function' ? type.items(node, segment) : type.items;
    } else if (isPlainObject(node)) {
      node = node[segment];
      childType = getPropertyType(type, segment, node);
    }
    if (!isNamedType(childType)) {
      return undefined;
    }
    type = childType;
  }
  return type;
}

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
  const identifiedFiles = new Set<Document>(); // the files that are walked from the root for every `$id` and `$anchor`
  const schemaResources = new Map<string, SchemaResource>(); // by the file and the `$id`, resolved to a URI
  // The schemas with an `$anchor`, by the URI of their document, `#`, and the name.
  const anchoredSchemas = new Map<string, { node: unknown; pointer: string }>();

  const resolvePromises: Array<Promise<unknown>> = [];
  resolveRefsInParallel(rootDocument.parsed, rootDocument, '#/', rootType);

  let resolved;
  do {
    resolved = await Promise.all(resolvePromises);
  } while (resolvePromises.length !== resolved.length);

  return resolvedRefMap;

  function toFileLocation(document: Document, pointer: string) {
    return isSchemaResource(document)
      ? new Location(document.file.source, pointer, document.source.absoluteRef)
      : new Location(document.source, pointer);
  }

  // A JSON pointer can lead into a schema with an `$id`, and a `$ref` there resolves against that `$id`.
  function enterSchemaResource(document: Document, node: unknown): Document {
    if (!isPlainObject(node) || typeof node.$id !== 'string') {
      return document;
    }
    const schemaId = externalRefResolver.resolveExternalRef(document.source.absoluteRef, node.$id);
    const schemaResource = schemaResources.get(
      makeRefId(getFile(document).source.absoluteRef, schemaId)
    );
    return schemaResource?.parsed === node ? schemaResource : document;
  }

  // The walker gets the file of a target, with the `$id` of the schema that holds the target.
  function toFileRef(resolvedRef: ResolvedRef): ResolvedRef {
    if (!resolvedRef.resolved || !isSchemaResource(resolvedRef.document)) {
      return resolvedRef;
    }
    const { file, source } = resolvedRef.document;
    return { ...resolvedRef, document: file, schemaId: source.absoluteRef };
  }

  // The `$ref`s of a part are followed after the walk of the whole part, with the schemas with an `$id`
  // inside it, so every `$anchor` and `$id` of the part is known, whatever the order of the schemas is.
  function resolveRefsInParallel(
    rootNode: unknown,
    rootNodeDocument: Document,
    rootNodePointer: string,
    type: NormalizedNodeType
  ) {
    const refFollowers: Array<() => void> = [];
    collectRefs(rootNode, rootNodeDocument, rootNodePointer, type, refFollowers, seenNodes);
    // A `$ref` of this part can point to an `$id` or an `$anchor` in another part of the file, so the file
    // is walked from its root too. The root has a known type when the pointer of the part leads from that
    // type to the type of the part: the file is a schema, as with `#/$defs/Order`, or a description, as
    // with `#/components/schemas/Order`.
    const file = getFile(rootNodeDocument);
    const isPartOfUnidentifiedFile = rootNode !== file.parsed && !identifiedFiles.has(file);
    if (refFollowers.length > 0 && isPartOfUnidentifiedFile && type !== unknownType) {
      const { pointer } = parseRef(rootNodePointer);
      const fileType = [type, rootType].find(
        (candidateType) => getTypeAtPointer(file, candidateType, pointer)?.name === type.name
      );
      if (fileType) {
        identifiedFiles.add(file);
        // The `$ref`s of the other parts are not followed here: a `$ref` that leads to a part follows them.
        collectRefs(file.parsed, file, '#/', fileType, [], new Map());
      }
    }
    for (const followCollectedRef of refFollowers) {
      followCollectedRef();
    }
  }

  function collectRefs(
    rootNode: unknown,
    rootNodeDocument: Document,
    rootNodePointer: string,
    type: NormalizedNodeType,
    refFollowers: Array<() => void>,
    walkedNodes: Map<string, Set<unknown>>
  ) {
    const rootNodeDocAbsoluteRef = rootNodeDocument.source.absoluteRef;

    walk(rootNode, type, rootNodeDocAbsoluteRef + rootNodePointer);

    // oxlint-disable-next-line sonarjs/cognitive-complexity
    function walk(node: unknown, type: NormalizedNodeType, nodeAbsoluteRef: string) {
      if (!isPlainObject(node) && !Array.isArray(node)) {
        return;
      }
      // the walker reads a scalar field, such as `example`, only when the field itself is a $ref
      if (type === resolvableScalarType && !isRef(node)) {
        return;
      }

      const seenNodesKey = `${type.name}::${rootNodeDocAbsoluteRef}`;
      let seenNodesOfType = walkedNodes.get(seenNodesKey);
      if (!seenNodesOfType) {
        seenNodesOfType = new Set();
        walkedNodes.set(seenNodesKey, seenNodesOfType);
      }
      if (seenNodesOfType.has(node)) {
        return;
      }

      seenNodesOfType.add(node);

      if (Array.isArray(node)) {
        const itemsType = type.items;
        // we continue resolving unknown types, but stop early on known scalars
        if (itemsType === undefined && type !== unknownType && type !== SpecExtension) {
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
            joinPointer(nodeAbsoluteRef, i)
          );
        }
        return;
      }

      // A schema with an `$id` is resolved as a document of its own, unless this walk already does that.
      if (
        hasSchemaId(node, type) &&
        !(isSchemaResource(rootNodeDocument) && rootNodeDocument.parsed === node)
      ) {
        const schemaResource = addSchemaResource(node, nodeAbsoluteRef);
        collectRefs(node, schemaResource, schemaResource.pointer, type, refFollowers, walkedNodes);
        return;
      }

      const anchor = node.$anchor;
      // A name can identify one schema of a document only, so the first schema with an `$anchor` keeps it.
      if (anchor && !anchoredSchemas.has(`${rootNodeDocAbsoluteRef}#${anchor}`)) {
        anchoredSchemas.set(`${rootNodeDocAbsoluteRef}#${anchor}`, {
          node,
          pointer: nodeAbsoluteRef.slice(rootNodeDocAbsoluteRef.length),
        });
      }

      for (const propName of Object.keys(node)) {
        let propValue = node[propName];
        let propType = getPropertyType(type, propName, propValue);

        if (!isNamedType(propType) && propType?.directResolveKeyAs) {
          walk(
            { $ref: propName },
            propType.directResolveKeyAs,
            joinPointer(nodeAbsoluteRef, escapePointerFragment(propName))
          );
        }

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

        walk(propValue, propType, joinPointer(nodeAbsoluteRef, escapePointerFragment(propName)));
      }

      if (isRef(node)) {
        refFollowers.push(() => {
          const promise = followRef(rootNodeDocument, node, {
            prev: null,
            node,
          }).then((resolvedRef) => {
            if (resolvedRef.resolved) {
              resolveRefsInParallel(
                resolvedRef.node,
                resolvedRef.document,
                resolvedRef.nodePointer!,
                type
              );
              // chain hops carry sibling keys that can contain refs of their own
              for (const chainHop of resolvedRef.chain ?? []) {
                resolveRefsInParallel(
                  chainHop.node,
                  chainHop.document,
                  chainHop.location.pointer,
                  type
                );
              }
            }
          });
          resolvePromises.push(promise);
        });
      }

      // handle example.externalValue as reference
      if (isExternalValue(node)) {
        refFollowers.push(() => {
          resolvePromises.push(
            followRef(rootNodeDocument, { $ref: node.externalValue }, { prev: null, node })
          );
        });
      }

      // An Arazzo source description without a `type`, which is walked as `OpenAPISourceDescription`,
      // is handled as a reference too: a visitor reads the type from its file.
      // The file is a description, so it is parsed whatever its extension is.
      if (
        type.name === 'OpenAPISourceDescription' &&
        node.type === undefined &&
        typeof node.url === 'string'
      ) {
        const sourceDescriptionRef = { $ref: node.url };
        refFollowers.push(() => {
          resolvePromises.push(
            followRef(rootNodeDocument, sourceDescriptionRef, { prev: null, node }, true)
          );
        });
      }
    }

    function addSchemaResource(
      node: Record<string, unknown> & { $id: string },
      nodeAbsoluteRef: string
    ): SchemaResource {
      const schemaId = externalRefResolver.resolveExternalRef(rootNodeDocAbsoluteRef, node.$id);
      const file = getFile(rootNodeDocument);
      const schemaResource = {
        source: new Source(schemaId, file.source.body, file.source.mimeType),
        parsed: node,
        file,
        pointer: nodeAbsoluteRef.slice(rootNodeDocAbsoluteRef.length),
      };
      // A URI can identify one schema of a file only, so the first schema with an `$id` keeps it.
      const fileSchemaId = makeRefId(file.source.absoluteRef, schemaId);
      if (!schemaResources.has(fileSchemaId)) {
        schemaResources.set(fileSchemaId, schemaResource);
      }
      // The walker finds the URI of the schema under its place, which is the id of no `$ref`.
      const { absolutePointer } = toFileLocation(schemaResource, schemaResource.pointer);
      resolvedRefMap.set(makeRefId(absolutePointer, '$id'), {
        resolved: true,
        isRemote: false,
        node,
        document: file,
        nodePointer: schemaResource.pointer,
        schemaId,
      });
      return schemaResource;
    }

    // The URI of a `$ref` can be the `$id` of a schema of the same file. In a schema with an `$id`,
    // any other target is loaded as a `$ref` of the file, so that an `$id` does not let a remote
    // document read a local file.
    function loadDocument(
      document: Document,
      uri: string,
      targetUri: string,
      isDescription: boolean
    ) {
      const file = getFile(document);
      const schemaResource = schemaResources.get(makeRefId(file.source.absoluteRef, targetUri));
      if (schemaResource) {
        return schemaResource;
      }
      return externalRefResolver.resolveDocument(
        file.source.absoluteRef,
        file === document ? uri : targetUri,
        isDescription
      );
    }

    async function followRef(
      document: Document,
      ref: OasRef,
      refStack: RefFrame,
      isDescription: boolean = false
    ): Promise<ResolvedRef> {
      if (hasRef(refStack.prev, ref)) {
        throw new Error('Self-referencing circular pointer');
      }

      if (isAnchor(ref.$ref)) {
        const anchor = anchoredSchemas.get(document.source.absoluteRef + ref.$ref);
        const resolvedRef: ResolvedRef = {
          resolved: true,
          isRemote: false,
          node: anchor?.node,
          document,
          nodePointer: anchor?.pointer ?? ref.$ref,
        };
        const refId = makeRefId(document.source.absoluteRef, ref.$ref);
        resolvedRefMap.set(refId, toFileRef(resolvedRef));
        return resolvedRef;
      }

      const { uri, pointer } = parseRef(ref.$ref);

      const targetUri =
        uri === null
          ? document.source.absoluteRef
          : externalRefResolver.resolveExternalRef(document.source.absoluteRef, uri);
      const isRemote = targetUri !== document.source.absoluteRef;

      let targetDoc: Document;
      try {
        targetDoc = isRemote
          ? ((await loadDocument(document, uri!, targetUri, isDescription)) as Document)
          : document;
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        const resolvedRef = {
          resolved: false as const,
          isRemote,
          document: undefined,
          nodePointer: pointer.reduce(
            (parentPointer, segment) => joinPointer(parentPointer, escapePointerFragment(segment)),
            '#/'
          ),
          error:
            error instanceof ResolveError || error instanceof YamlParseError
              ? error
              : new ResolveError(error),
        };
        const refId = makeRefId(document.source.absoluteRef, ref.$ref);
        resolvedRefMap.set(refId, resolvedRef);
        // a copy, because the caller changes the pointer when it follows the rest of its own pointer
        return { ...resolvedRef };
      }

      let resolvedRef: ResolvedRef = {
        resolved: true,
        document: targetDoc,
        isRemote,
        node: document.parsed,
        nodePointer: getRootPointer(targetDoc),
      };

      let target = targetDoc.parsed;

      const segments = pointer;
      for (const segment of segments) {
        if (isPlainObject(target) && target[segment] !== undefined) {
          target = target[segment];
          resolvedRef.nodePointer = joinPointer(
            resolvedRef.nodePointer!,
            escapePointerFragment(segment)
          );
        } else if (Array.isArray(target) && target[+segment] !== undefined) {
          target = target[+segment];
          resolvedRef.nodePointer = joinPointer(
            resolvedRef.nodePointer!,
            escapePointerFragment(segment)
          );
        } else if (isRef(target) && target !== ref) {
          // The pointer goes on in the target of another `$ref` on its way. It can meet the `$ref` that is
          // followed, because a pointer in a schema with an `$id` starts at that schema, and then it has no target.
          resolvedRef = await followRef(targetDoc, target, pushRef(refStack, target));
          // a chain collected while traversing into a ref does not belong to the outer ref
          resolvedRef.chain = undefined;
          targetDoc = resolvedRef.document || targetDoc;

          if (isPlainObject(resolvedRef.node)) {
            target = resolvedRef.node[segment];
            resolvedRef.nodePointer = joinPointer(
              resolvedRef.nodePointer!,
              escapePointerFragment(segment)
            );
          } else if (Array.isArray(resolvedRef.node)) {
            target = resolvedRef.node[+segment];
            resolvedRef.nodePointer = joinPointer(
              resolvedRef.nodePointer!,
              escapePointerFragment(segment)
            );
          } else {
            target = undefined;
            resolvedRef.nodePointer = joinPointer(
              resolvedRef.nodePointer!,
              escapePointerFragment(segment)
            );
            break;
          }
        } else {
          // the pointer of a missing part includes the missing segment, so that it differs from the pointer of the parent
          target = undefined;
          resolvedRef.nodePointer = joinPointer(
            resolvedRef.nodePointer!,
            escapePointerFragment(segment)
          );
          break;
        }
        targetDoc = enterSchemaResource(targetDoc, target);
      }

      resolvedRef.node = target;
      resolvedRef.document = targetDoc;
      const refId = makeRefId(document.source.absoluteRef, ref.$ref);
      if (resolvedRef.document && isRef(target)) {
        // a $ref with sibling keys is a composition, not an alias — record it as a chain hop
        const chainHop: ResolvedRefChainHop | undefined = isRefWithSiblings(target)
          ? {
              node: target,
              document: resolvedRef.document,
              location: toFileLocation(resolvedRef.document, resolvedRef.nodePointer!),
            }
          : undefined;
        resolvedRef = await followRef(resolvedRef.document, target, pushRef(refStack, target));
        if (chainHop && resolvedRef.resolved) {
          // rebuilt, not mutated: the chain array is shared with the inner recursion's map entry
          resolvedRef = { ...resolvedRef, chain: [chainHop, ...(resolvedRef.chain ?? [])] };
        }
      }
      resolvedRefMap.set(refId, toFileRef(resolvedRef));
      return { ...resolvedRef };
    }
  }
}
