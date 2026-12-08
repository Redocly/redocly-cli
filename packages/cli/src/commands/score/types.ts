import type { OutputFormat } from '@redocly/openapi-core';

export type ScoreFormat = Extract<OutputFormat, 'stylish' | 'json'> | 'ndjson';

export type ScoreErrorCode =
  | 'not-found'
  | 'parse'
  | 'not-an-api'
  | 'unsupported-spec'
  | 'unresolved-ref'
  | 'invalid-structure'
  | 'config'
  | 'unexpected';

export interface OperationMetrics {
  path: string;
  method: string;
  operationId?: string;

  parameterCount: number;
  requiredParameterCount: number;
  paramsWithDescription: number;
  requestBodyPresent: boolean;

  topLevelWritableFieldCount: number;
  maxRequestSchemaDepth: number;
  maxResponseSchemaDepth: number;

  polymorphismCount: number;
  anyOfCount: number;
  hasDiscriminator: boolean;

  operationDescriptionPresent: boolean;
  schemaPropertiesWithDescription: number;
  totalSchemaProperties: number;

  constraintCount: number;

  requestExamplePresent: boolean;
  responseExamplePresent: boolean;
  responseBodyPresent: boolean;

  structuredErrorResponseCount: number;
  totalErrorResponses: number;

  ambiguousIdentifierCount: number;

  refsUsed: Set<string>;
  /** The nodes each kind of edit changes in this operation, so that a recommendation counts a shared node once. */
  editTargets: Record<RecommendationKind, unknown[]>;
}

export interface DocumentMetrics {
  operationCount: number;
  operations: Map<string, OperationMetrics>;
}

export interface Subscores {
  parameterSimplicity: number;
  schemaSimplicity: number;
  documentationQuality: number;
  constraintClarity: number;
  exampleCoverage: number;
  errorClarity: number;
  dependencyClarity: number;
  identifierClarity: number;
  polymorphismClarity: number;
}

export interface OperationScores {
  agentReadiness: number;
  subscores: Subscores;
}

export interface HotspotOperation {
  path: string;
  method: string;
  operationId?: string;
  agentReadinessScore: number;
  reasons: string[];
}

export interface HotspotReason {
  subscore: keyof Subscores;
  reason: string;
  detail?: string;
}

export type RecommendationKind =
  | 'constraint'
  | 'operation-description'
  | 'parameter-description'
  | 'property-description'
  | 'request-example'
  | 'response-example'
  | 'structured-error';

export interface OperationRef {
  method: string;
  path: string;
  operationId?: string;
}

export interface Recommendation {
  kind: RecommendationKind;
  subscore: keyof Subscores;
  impact: number;
  count: number;
  operations: OperationRef[];
  safe: boolean;
}

export interface DesignFinding {
  subscore: keyof Subscores;
  reason: string;
  operations: OperationRef[];
}

export interface ScoreResult {
  agentReadiness: number;
  discoverability: number;
  subscores: Subscores;
  rawMetrics: DocumentMetrics;
  hotspots: HotspotOperation[];
  operationScores: Map<string, OperationScores>;
  dependencyDepths: Map<string, number>;
  reachableScore: number;
  recommendations: Recommendation[];
  designFindings: DesignFinding[];
}

export interface ScoringThresholds {
  maxParamsGood: number;
  maxDepthGood: number;
  maxPolymorphismGood: number;
  maxDependencyDepthGood: number;
  maxAmbiguousGood: number;
  maxOperationsForDiscoverability: number;
}

export interface ScoringWeights {
  parameterSimplicity: number;
  schemaSimplicity: number;
  documentationQuality: number;
  constraintClarity: number;
  exampleCoverage: number;
  errorClarity: number;
  dependencyClarity: number;
  identifierClarity: number;
  polymorphismClarity: number;
  anyOfPenaltyMultiplier: number;
  discoverabilityWeight: number;
}

export interface ScoringConstants {
  thresholds: ScoringThresholds;
  weights: ScoringWeights;
  hotspotLimit: number;
}

export interface DebugSchemaEntry {
  ref: string | null;
  depth: number;
  propertyNames: string[];
  polymorphism: { oneOf?: number; anyOf?: number; allOf?: number };
  constraintCount: number;
}

export interface DebugMediaTypeLog {
  context: string;
  entries: DebugSchemaEntry[];
  totalProperties: number;
  totalPolymorphism: number;
  totalConstraints: number;
  maxDepth: number;
}

export interface SchemaStats {
  maxDepth: number;
  polymorphismCount: number;
  anyOfCount: number;
  hasDiscriminator: boolean;
  totalSchemaProperties: number;
  schemaPropertiesWithDescription: number;
  constraintCount: number;
  hasPropertyExamples: boolean;
  writableTopLevelFields: number;
  refsUsed: string[];
  propertiesWithoutDescription: unknown[];
  propertiesWithoutConstraint: unknown[];
  debugEntries?: DebugSchemaEntry[];
}
