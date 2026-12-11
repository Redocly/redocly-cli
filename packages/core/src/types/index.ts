import { getOwn } from '../utils/get-own.js';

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
  description?: string;
  documentationLink?: string;
  deprecated?: boolean;
  replacement?: string;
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
  description?: string;
  documentationLink?: string;
  deprecated?: boolean;
  replacement?: string;
};

export type NodeType = {
  properties: Record<string, PropType | ResolveTypeFn>;
  additionalProperties?: PropType | ResolveTypeFn;
  items?: PropType | ResolveTypeFn;
  minItems?: number;
  required?: string[] | ((value: any, key: string | number | undefined) => string[]);
  requiredOneOf?: string[];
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

/** Returns the type of a property of a node: the declared type, or the type of the additional properties. */
export function getPropertyType(
  type: NormalizedNodeType,
  propName: string,
  propValue: unknown
): NormalizedPropType {
  let propType = getOwn(type.properties, propName);
  if (propType === undefined) propType = type.additionalProperties;
  if (typeof propType === 'function') propType = propType(propValue, propName);
  return propType;
}
