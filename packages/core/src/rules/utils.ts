import type { Context as AjvContext } from '@redocly/ajv/dist/2020.js';
import { distance as levenshtein } from 'fastest-levenshtein';

import { detectSpec, getSourceDescriptionType } from '../detect-spec.js';
import { isMappingRef, isRef, Location } from '../ref-utils.js';
import type { ResolvedRefChainHop } from '../resolve.js';
import type { Parameter, SourceDescription, Step, Workflow } from '../typings/arazzo.js';
import type { Async2Operation, Async2OperationTrait } from '../typings/asyncapi2.js';
import type { Async3Operation, Async3OperationTrait } from '../typings/asyncapi3.js';
import type {
  Oas3Example,
  Oas3Schema,
  Oas3SecurityScheme,
  Oas3Tag,
  Oas3_2Tag,
  Oas3_1Schema,
  OasRef,
  Referenced,
} from '../typings/openapi.js';
import type { Oas2Schema, Oas2Tag } from '../typings/swagger.js';
import { getOwn } from '../utils/get-own.js';
import { isDefined } from '../utils/is-defined.js';
import { isNotEmptyArray } from '../utils/is-not-empty-array.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { regexFromString } from '../utils/regex-from-string.js';
import type { NonUndefined, UserContext } from '../walk.js';
import { type AjvValidator } from './ajv.js';

export type AnySchema =
  | Oas3Schema
  | Oas3_1Schema
  | (Oas2Schema & { anyOf?: undefined; oneOf?: undefined });

export const resolveSchema = <T extends NonUndefined>(
  schemaOrRef: Referenced<T> | undefined,
  ctx: UserContext,
  location?: Location
): {
  schema?: T;
  location?: Location;
  chain?: ResolvedRefChainHop[];
} => {
  if (isRef(schemaOrRef)) {
    const resolved = ctx.resolve<T>(schemaOrRef, location?.source.absoluteRef);
    return resolved
      ? { schema: resolved.node, location: resolved.location, chain: resolved.chain }
      : { schema: undefined, location };
  }

  return { schema: schemaOrRef, location };
};

const schemaDefinesProperty = (
  schema: AnySchema,
  propertyName: string,
  ctx: UserContext,
  visited: Set<AnySchema | OasRef>,
  location?: Location
): boolean => {
  if (schema.properties && getOwn(schema.properties, propertyName) !== undefined) {
    return true;
  }

  if (
    schema.allOf?.some((branch) => schemaHasProperty(branch, propertyName, ctx, visited, location))
  ) {
    return true;
  }

  if (
    isNotEmptyArray<AnySchema>(schema.anyOf) &&
    schema.anyOf.every((branch) =>
      schemaHasProperty(branch, propertyName, ctx, new Set(visited), location)
    )
  ) {
    return true;
  }

  if (
    isNotEmptyArray<AnySchema>(schema.oneOf) &&
    schema.oneOf.every((branch) =>
      schemaHasProperty(branch, propertyName, ctx, new Set(visited), location)
    )
  ) {
    return true;
  }

  return false;
};

export const schemaHasProperty = (
  schemaOrRef: Referenced<AnySchema> | undefined,
  propertyName: string,
  ctx: UserContext,
  visited: Set<AnySchema | OasRef> = new Set(),
  resolveLocation?: Location
): boolean => {
  // a $ref can carry sibling keywords that compose the target, so check them first
  if (
    isRef(schemaOrRef) &&
    schemaDefinesProperty(schemaOrRef as AnySchema, propertyName, ctx, visited, resolveLocation)
  ) {
    return true;
  }

  const { schema, location, chain } = resolveSchema(schemaOrRef, ctx, resolveLocation);
  if (!schema) return false;

  if (!visited.has(schema)) {
    visited.add(schema);
    if (schemaDefinesProperty(schema, propertyName, ctx, visited, location)) {
      return true;
    }
  }

  // composed $refs the resolution chased through contribute their sibling keywords too,
  // even when the chain end was already visited through another branch
  for (const chainHop of chain ?? []) {
    if (!isPlainObject(chainHop.node) || visited.has(chainHop.node as AnySchema)) {
      continue;
    }
    visited.add(chainHop.node as AnySchema);
    if (
      schemaDefinesProperty(
        chainHop.node as AnySchema,
        propertyName,
        ctx,
        visited,
        chainHop.location
      )
    ) {
      return true;
    }
  }

  return false;
};

export function oasTypeOf(value: unknown) {
  if (Array.isArray(value)) {
    return 'array';
  } else if (value === null) {
    return 'null';
  } else if (Number.isInteger(value)) {
    return 'integer';
  } else {
    return typeof value;
  }
}

type SecuredOperation = Async2Operation | Async3Operation;
type SecuredTrait = Async2OperationTrait | Async3OperationTrait;

// In OpenAPI 3.2, a Security Requirement Object can name a security scheme by its URI.
export function resolveSecuritySchemeUri(
  name: string,
  { resolve, specVersion }: Pick<UserContext, 'resolve' | 'specVersion'>
): { node: Oas3SecurityScheme; location: Location } | undefined {
  if (specVersion !== 'oas3_2' || !isMappingRef(name)) return undefined;

  const { node, location } = resolve<Oas3SecurityScheme>({ $ref: name });
  if (!location || !isPlainObject(node)) return undefined;
  return { node, location };
}

export function hasSecurityRequirements(node: { security?: unknown } | undefined): boolean {
  const security = node?.security;
  return Array.isArray(security) && security.length > 0;
}

export function isAsyncOperationSecured(
  operation: SecuredOperation | undefined,
  resolve: UserContext['resolve'],
  resolveFrom?: string
): boolean {
  if (hasSecurityRequirements(operation)) return true;
  if (!Array.isArray(operation?.traits)) return false;
  for (const trait of operation.traits) {
    const traitNode = isRef(trait) ? resolve<SecuredTrait>(trait, resolveFrom).node : trait;
    if (hasSecurityRequirements(traitNode)) return true;
  }
  return false;
}

/**
 * Checks if value matches specified JSON schema type
 *
 * @param {*} value - value to check
 * @param {JSONSchemaType} type - JSON Schema type
 * @returns boolean
 */
export function matchesJsonSchemaType(value: unknown, type: string, nullable: boolean): boolean {
  if (nullable && value === null) {
    return true;
  }

  switch (type) {
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isPlainObject(value);
    case 'null':
      return value === null;
    case 'integer':
      return Number.isInteger(value);
    default:
      return typeof value === type;
  }
}

export function missingRequiredField(type: string, field: string): string {
  return `${type} object should contain \`${field}\` field.`;
}

export function missingRequiredOneOfFields(type: string, fields: string[]): string {
  return `${type} object should contain one of the fields: ${fields
    .map((field) => `\`${field}\``)
    .join(', ')}.`;
}

export function fieldNonEmpty(type: string, field: string): string {
  return `${type} object \`${field}\` must be non-empty string.`;
}

export function validateDefinedAndNonEmpty({
  fieldName,
  value,
  ctx,
  reference,
}: {
  fieldName: string;
  value: any;
  ctx: UserContext;
  reference?: string;
}) {
  if (!isPlainObject(value)) {
    return;
  }

  if (value[fieldName] === undefined) {
    ctx.report({
      message: missingRequiredField(ctx.type.name, fieldName),
      location: ctx.location.child([fieldName]).key(),
      reference,
    });
  } else if (!value[fieldName]) {
    ctx.report({
      message: fieldNonEmpty(ctx.type.name, fieldName),
      location: ctx.location.child([fieldName]).key(),
      reference,
    });
  }
}

export function validateOneOfDefinedAndNonEmpty({
  fieldNames,
  value,
  ctx,
  reference,
}: {
  fieldNames: string[];
  value: any;
  ctx: UserContext;
  reference?: string;
}) {
  if (!isPlainObject(value)) {
    return;
  }
  if (!fieldNames.some((fieldName) => value.hasOwnProperty(fieldName))) {
    ctx.report({
      message: missingRequiredOneOfFields(ctx.type.name, fieldNames),
      location: ctx.location.key(),
      reference,
    });
  }
  for (const fieldName of fieldNames) {
    if (value.hasOwnProperty(fieldName) && !value[fieldName]) {
      ctx.report({
        message: fieldNonEmpty(ctx.type.name, fieldName),
        location: ctx.location.child([fieldName]).key(),
        reference,
      });
    }
  }
}

export function getSuggest(given: string, variants: string[]): string[] {
  if (given === null) return variants;

  if (typeof given !== 'string' || !variants.length) return [];

  const distances: Array<{ variant: string; distance: number }> = [];

  for (let i = 0; i < variants.length; i++) {
    const distance = levenshtein(given, variants[i]);
    if (distance < 4) {
      distances.push({ distance, variant: variants[i] });
    }
  }

  distances.sort((a, b) => a.distance - b.distance);

  // if (bestMatch.distance <= 4) return bestMatch.string;
  return distances.map((d) => d.variant);
}

export function getExampleValueToValidate(
  example: unknown
): { value: unknown; field: 'dataValue' | 'value' } | undefined {
  if (!isPlainObject<Oas3Example>(example)) return undefined;
  if (isDefined(example.dataValue)) return { value: example.dataValue, field: 'dataValue' };
  if (isDefined(example.value)) return { value: example.value, field: 'value' };
  return undefined;
}

export function validateExample({
  example,
  schema,
  options,
  reference,
}: {
  example: any;
  schema: Referenced<Oas3Schema | Oas3_1Schema>;
  options: {
    location: Location;
    ctx: UserContext;
    validator: AjvValidator;
    allowAdditionalProperties: boolean;
    ajvContext?: AjvContext;
  };
  reference?: string;
}) {
  const { location, ctx, validator, allowAdditionalProperties, ajvContext } = options;
  const { resolve, location: parentLocation, report, specVersion } = ctx;
  try {
    const { valid, errors } = validator.validate(example, schema, {
      schemaLoc: parentLocation.child('schema'),
      instancePath: location.pointer,
      resolve,
      allowAdditionalProperties,
      ajvContext,
      specVersion,
    });
    if (!valid) {
      for (const error of errors) {
        report({
          message: `Example value must conform to the schema: ${error.message}.`,
          location: {
            ...new Location(location.source, error.instancePath),
            reportOnKey:
              error.keyword === 'unevaluatedProperties' || error.keyword === 'additionalProperties',
          },
          from: parentLocation,
          suggest: error.suggest,
          reference,
        });
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (message === 'discriminator: requires oneOf or anyOf composite keyword') {
      return;
    }

    report({
      message: `Example validation errored: ${message}.`,
      location: parentLocation.child('schema'),
      from: parentLocation,
      reference,
    });
  }
}

const MAX_ENUM_VALUES_IN_MESSAGE = 10;

export function validateSchemaEnumType(
  schemaEnum: string[],
  propertyValue: string,
  propName: string,
  refLocation: Location | undefined,
  { report, location }: UserContext,
  documentationLink?: string
) {
  if (!schemaEnum) {
    return;
  }
  if (!schemaEnum.includes(propertyValue)) {
    const message =
      schemaEnum.length > MAX_ENUM_VALUES_IN_MESSAGE
        ? `\`${propName}\` "${propertyValue}" is not a valid value.${
            documentationLink ? ` See the supported values: ${documentationLink}.` : ''
          }`
        : `\`${propName}\` can be one of the following only: ${schemaEnum
            .map((type) => `"${type}"`)
            .join(', ')}.`;
    report({
      location,
      message,
      from: refLocation,
      suggest: getSuggest(propertyValue, schemaEnum),
    });
  }
}

export function validateResponseCodes({
  responseCodes,
  codeRange,
  report,
  reference,
  disallowDefault = false,
}: {
  responseCodes: string[];
  codeRange: string;
  report: UserContext['report'];
  reference?: string;
  disallowDefault?: boolean;
}) {
  const responseCodeRegexp = new RegExp(`^${codeRange[0]}[0-9Xx]{2}$`);

  const containsNeededCode = responseCodes.some(
    (code) =>
      (!disallowDefault && codeRange === '2XX' && code === 'default') || // It's OK to replace 2xx codes with the default
      responseCodeRegexp.test(code)
  );

  if (!containsNeededCode) {
    report({
      message: `Operation must have at least one \`${codeRange}\` response.`,
      location: { reportOnKey: true },
      reference,
    });
  }
}

export function getTagName(tag: Oas2Tag | Oas3Tag | Oas3_2Tag, ignoreCase: boolean): string {
  return ignoreCase ? tag.name.toLowerCase() : tag.name;
}

// The name in `$sourceDescriptions.<name>.<reference>` and in `{$sourceDescriptions.<name>.url}#/paths/...`
export const SOURCE_DESCRIPTION_REFERENCE = /\$sourceDescriptions\.([^.}#]+)/;

// An exception is an exact component name, or a regular expression when it starts with a slash:
// a component name cannot contain one.
export function createExceptionMatcher(
  exceptions?: (string | number)[] | null
): (name: string) => boolean {
  if (exceptions && !Array.isArray(exceptions)) {
    throw new Error('no-unused-components `exceptions` option must be an array');
  }

  const names = new Set<string>();
  const patterns: RegExp[] = [];

  for (const exception of (exceptions ?? []).map(String)) {
    const pattern = exception.startsWith('/') && regexFromString(exception);
    if (pattern) {
      patterns.push(pattern);
    } else {
      names.add(exception);
    }
  }

  // `search` ignores the `lastIndex` that `test` keeps between calls for the `g` and `y` flags.
  return (name) => names.has(name) || patterns.some((pattern) => name.search(pattern) !== -1);
}

// The specification does not require the `type`, so a missing one is filled in from the file of the
// source description, which the resolver loads as a reference.
export function withDetectedTypes(
  sourceDescriptions: SourceDescription[],
  { resolve }: UserContext
): SourceDescription[] {
  // The value can have a wrong type: the rules also run on a description that `struct` rejects.
  if (!Array.isArray(sourceDescriptions)) return [];

  return sourceDescriptions.map((sourceDescription) => {
    if (!isPlainObject(sourceDescription) || sourceDescription.type !== undefined) {
      return sourceDescription;
    }
    let type: SourceDescription['type'];
    try {
      type = getSourceDescriptionType(detectSpec(resolve({ $ref: sourceDescription.url }).node));
    } catch {
      // the type stays unknown when the file cannot be read or is not a known description
    }
    return { ...sourceDescription, type };
  });
}

// The `workflowId` of an Arazzo step or action references a workflow of the document,
// or a workflow of another Arazzo document: $sourceDescriptions.<name>.<workflowId>
export function validateWorkflowIdDefined({
  workflowId,
  workflows,
  sourceDescriptions,
  ctx,
  reference,
}: {
  workflowId: unknown;
  workflows: Workflow[];
  sourceDescriptions: SourceDescription[];
  ctx: UserContext;
  reference: string;
}) {
  if (typeof workflowId !== 'string') return;

  const reportUndefined = (message: string) =>
    ctx.report({
      message,
      location: ctx.location.child(['workflowId']),
      reference,
    });

  if (workflowId.startsWith('$sourceDescriptions.')) {
    const [, sourceName, sourceWorkflowId] = workflowId.split('.');
    // The `spec-sourceDescriptions-defined` rule reports a source description that is not defined,
    // and one of an unknown type can still be an Arazzo description.
    const sourceType = sourceDescriptions.find(
      (sourceDescription) => sourceDescription?.name === sourceName
    )?.type;

    if (!sourceName || !sourceWorkflowId) {
      reportUndefined(
        `The reference \`${workflowId}\` must have the form \`$sourceDescriptions.<name>.<workflowId>\`.`
      );
    } else if (sourceType && sourceType !== 'arazzo') {
      reportUndefined(
        `The source description \`${sourceName}\` must have the \`arazzo\` type to contain workflows.`
      );
    }
    return;
  }

  if (!workflows.some((workflow) => workflow?.workflowId === workflowId)) {
    reportUndefined(`The workflow \`${workflowId}\` is not defined in \`workflows\`.`);
  }
}

// A reusable object points to a parameter with `$components.parameters.<name>`,
// and resolves to `undefined` when `components` does not define that parameter.
// The struct rule reports parameters of a wrong type, so the rules only have to skip them.
export function resolveArazzoParameters(
  parameters: Parameter[] | undefined,
  reusableParameters: Record<string, Parameter> | undefined
): (Parameter | undefined)[] {
  if (!Array.isArray(parameters)) {
    return [];
  }

  return parameters.map((parameter) => {
    if (typeof parameter?.reference !== 'string') {
      return parameter;
    }

    return isPlainObject(reusableParameters)
      ? reusableParameters[parameter.reference.replace('$components.parameters.', '')]
      : undefined;
  });
}

// The `type` of the source description that a step calls, and `arazzo` for a step that runs a workflow.
// `undefined` when the source description of the step or its type is not known.
export function getArazzoStepSourceType(
  step: Step,
  sourceDescriptions: SourceDescription[]
): string | undefined {
  if (step.workflowId !== undefined) return 'arazzo';
  // the Respect `x-operation` extension sends an HTTP request, as a call to an OpenAPI operation does
  if (step['x-operation'] !== undefined) return 'openapi';

  // the source description of a step with `channelPath` is not looked up
  const reference = step.operationId ?? step.operationPath;
  if (typeof reference !== 'string') return undefined;

  // an `arazzo` source description defines workflows, not operations, so it is in neither collection
  const operationSourceTypes = new Set<string | undefined>();
  const operationSourceTypesByName = new Map<string, string | undefined>();
  for (const sourceDescription of sourceDescriptions) {
    if (sourceDescription?.type === 'arazzo') continue;

    // every other source description counts: one without a `name` still defines operations,
    // and the `type` of one behind a `$ref` is not known here
    operationSourceTypes.add(sourceDescription?.type);
    if (typeof sourceDescription?.name === 'string') {
      operationSourceTypesByName.set(sourceDescription.name, sourceDescription.type);
    }
  }

  const sourceName = reference.match(SOURCE_DESCRIPTION_REFERENCE)?.[1];
  if (sourceName) return operationSourceTypesByName.get(sourceName);

  // Respect also accepts the short form <sourceDescriptionName>.<operationId>
  const [shortFormName, ...operationIdParts] = reference.split('.');
  if (operationIdParts.length > 0 && operationSourceTypesByName.has(shortFormName)) {
    return operationSourceTypesByName.get(shortFormName);
  }

  // An `operationId` without a source name belongs to one of the source descriptions that
  // define operations, so the kind of the step is known when they all have the same type.
  return operationSourceTypes.size === 1 ? [...operationSourceTypes][0] : undefined;
}

// An expression embedded in a string, such as `{$sourceDescriptions.<name>.url}` in
// `{$sourceDescriptions.<name>.url}#/paths/~1orders~1{orderId}/get`. Spaces can surround it.
// A group without `$`, such as the path template `{orderId}`, is not an expression.
const EMBEDDED_EXPRESSION = /\{\s*(\$[^{}]*)\}/g;

export function embeddedExpressions(text: string): string[] {
  return Array.from(text.matchAll(EMBEDDED_EXPRESSION), ([, expression]) => expression.trimEnd());
}

// The chains of nodes that lead back to the node they start from, such as `[a, b, a]`.
// `links` maps a node to the nodes it leads to: the keys of the inner map.
// Cycles can share nodes, so a node of a cycle is in at least one chain, not in each chain it belongs to.
export function findCycles<Node>(links: Map<Node, Map<Node, unknown>>): Node[][] {
  const cycles: Node[][] = [];

  for (const startNode of links.keys()) {
    if (cycles.some((cycle) => cycle.includes(startNode))) continue;

    const cycle = findCycle(startNode, links);
    if (cycle) cycles.push(cycle);
  }

  return cycles;
}

function findCycle<Node>(
  startNode: Node,
  links: Map<Node, Map<Node, unknown>>
): Node[] | undefined {
  const visitedNodes = new Set<Node>();
  const chains = [[startNode]];

  // the loop also reads the chains that it adds, from the shortest to the longest
  for (const chain of chains) {
    for (const nextNode of links.get(chain[chain.length - 1])?.keys() ?? []) {
      if (nextNode === startNode) return [...chain, nextNode];
      if (visitedNodes.has(nextNode)) continue;

      visitedNodes.add(nextNode);
      chains.push([...chain, nextNode]);
    }
  }

  return undefined;
}
