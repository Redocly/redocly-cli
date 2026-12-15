export type ScalarSchema = {
  name?: never;
  type?: 'string' | 'boolean' | 'number' | 'integer' | 'object' | 'array';
  items?: ScalarSchema;
  minItems?: number;
  enum?: string[];
  pattern?: RegExp;
  patternMessage?: string;
  isExample?: boolean;
  resolvable?: boolean;
  directResolveAs?: string;
  minimum?: number;
  format?: string;
  description?: string;
  documentationLink?: string;
};

export type NormalizedScalarSchema = {
  name?: never;
  type?: 'string' | 'boolean' | 'number' | 'integer' | 'object' | 'array';
  items?: NormalizedScalarSchema;
  minItems?: number;
  enum?: string[];
  pattern?: RegExp;
  patternMessage?: string;
  directResolveAs?: NormalizedNodeType;
  resolvable: boolean;
  minimum?: number;
  format?: string;
  description?: string;
  documentationLink?: string;
};

export type NodeType = {
  properties: Record<string, PropType | ResolveTypeFn>;
  additionalProperties?: PropType | ResolveTypeFn;
  items?: PropType | ResolveTypeFn;
  minItems?: number;
  required?: string[] | ((value: any, key: string | number | undefined) => string[]);
  requiredOneOf?: string[];
  /** @deprecated Don't add new uses. For a field that is valid only with a value of another field, describe the case with node types, or write a rule when node types cannot describe it. */
  allowed?: (value: any) => string[] | undefined;
  extensionsPrefix?: string;
  description?: string;
  documentationLink?: string;
  deprecatedProperties?: Record<string, { replacement?: string }>;
};
export type PropType = string | NodeType | ScalarSchema | undefined | null;
export type ResolveTypeFn = (value: any, key: string) => string | PropType;

export type NormalizedNodeType = {
  name: string;
  properties: Record<string, NormalizedPropType | NormalizedResolveTypeFn>;
  // the properties whose schema, or the schema of their list items, has the `uri-reference` or `icon-src` format
  uriReferenceProperties?: string[];
  additionalProperties?: NormalizedPropType | NormalizedResolveTypeFn;
  items?: NormalizedPropType | NormalizedResolveTypeFn;
  minItems?: number;
  required?: string[] | ((value: any, key: string | number | undefined) => string[]);
  requiredOneOf?: string[];
  allowed?: (value: any) => string[] | undefined;
  extensionsPrefix?: string;
  directResolveAs?: NormalizedNodeType;
  description?: string;
  documentationLink?: string;
  deprecatedProperties?: Record<string, { replacement?: string }>;
};

type NormalizedPropType = NormalizedNodeType | NormalizedScalarSchema | null | undefined;
type NormalizedResolveTypeFn = (value: any, key: string) => NormalizedPropType;

export function listOf(
  typeName: string,
  opts: { name?: string; description?: string; documentationLink?: string; minItems?: number } = {}
) {
  return {
    name: `${typeName}List`,
    properties: {},
    items: typeName,
    ...opts,
  };
}

export function mapOf(
  typeName: string,
  opts: { description?: string; documentationLink?: string; extensionsPrefix?: string } = {}
) {
  return {
    name: `${typeName}Map`,
    properties: {},
    additionalProperties: () => typeName,
    ...opts,
  };
}

export const SpecExtension: NormalizedNodeType = {
  name: 'SpecExtension',
  properties: {},
  // skip validation of additional properties for unknown extensions
  additionalProperties: { resolvable: true },
};

export function normalizeTypes(
  types: Record<string, NodeType>,
  options: { doNotResolveExamples?: boolean } = {}
): Record<string, NormalizedNodeType> {
  const normalizedTypes: Record<string, NormalizedNodeType> = {};

  for (const typeName of Object.keys(types)) {
    normalizedTypes[typeName] = {
      ...types[typeName],
      name: typeName,
    } as NormalizedNodeType;
  }

  for (const type of Object.values(normalizedTypes)) {
    normalizeType(type);
  }

  // all type trees have a SpecExtension type by default
  normalizedTypes['SpecExtension'] = SpecExtension;

  return normalizedTypes;

  function normalizeType(type: NormalizedNodeType) {
    if (type.additionalProperties) {
      type.additionalProperties = resolveType(type.additionalProperties);
    }
    if (type.items) {
      type.items = resolveType(type.items);
    }

    if (type.properties) {
      const mappedProps: Record<string, any> = {};
      for (const [propName, prop] of Object.entries(type.properties)) {
        mappedProps[propName] = resolveType(prop);

        if (options.doNotResolveExamples && prop && (prop as ScalarSchema).isExample) {
          mappedProps[propName] = {
            ...prop,
            resolvable: false,
          };
        }
      }
      type.properties = mappedProps;
      const uriReferenceProperties = Object.keys(mappedProps).filter((propName) =>
        isUriReference(mappedProps[propName])
      );
      if (uriReferenceProperties.length) {
        type.uriReferenceProperties = uriReferenceProperties;
      }
    }
  }

  // typings are painful here...
  function resolveType(
    type: NormalizedPropType | NormalizedResolveTypeFn | string
  ): NormalizedPropType | NormalizedResolveTypeFn {
    if (typeof type === 'string') {
      if (!normalizedTypes[type]) {
        throw new Error(`Unknown type name found: ${type}`);
      }
      return normalizedTypes[type];
    } else if (typeof type === 'function') {
      return (value: unknown, key: string) =>
        resolveType((type as NormalizedResolveTypeFn)(value, key)) as NormalizedPropType;
    } else if (isNamedType(type)) {
      type = { ...type };
      normalizeType(type);
      return type;
    } else if (type?.directResolveAs !== undefined) {
      return {
        ...type,
        directResolveAs: (resolveType(type.directResolveAs) ?? undefined) as NormalizedNodeType,
      };
    } else {
      return type;
    }
  }
}

export function isNamedType(t: NormalizedPropType): t is NormalizedNodeType {
  return typeof t?.name === 'string';
}

// the format of a property that holds file paths: one path or a list of paths (`uri-reference`),
// an icon name, an image path or `<path> <name>` pairs (`icon-src`); undefined when it holds none
export function getUriReferenceKind(
  prop: NormalizedPropType | NormalizedResolveTypeFn
): 'uri-reference' | 'icon-src' | undefined {
  if (typeof prop === 'function' || !prop || isNamedType(prop)) {
    return undefined;
  }
  const format = prop.format ?? prop.items?.format;
  return format === 'uri-reference' || format === 'icon-src' ? format : undefined;
}

function isUriReference(prop: NormalizedPropType | NormalizedResolveTypeFn) {
  return getUriReferenceKind(prop) !== undefined;
}
