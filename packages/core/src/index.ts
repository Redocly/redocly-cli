export { doesYamlFileExist } from './utils/does-yaml-file-exist.js';
export { dequal } from './utils/dequal.js';
export { isEmptyObject } from './utils/is-empty-object.js';
export { isNotEmptyArray } from './utils/is-not-empty-array.js';
export { isNotEmptyObject } from './utils/is-not-empty-object.js';
export { isPlainObject } from './utils/is-plain-object.js';
export { isString } from './utils/is-string.js';
export { isTruthy } from './utils/is-truthy.js';
export { keysOf } from './utils/keys-of.js';
export { pause } from './utils/pause.js';
export { pluralize } from './utils/pluralize.js';
export { isPropertyExcludedFromTarget, toAjvSchema } from './utils/to-ajv-schema.js';
export {
  createAjv,
  getAjvDialect,
  type AjvContext,
  type AjvDialect,
  type AjvErrorObject,
  type AjvInstance,
  type AjvOptions,
  type AjvValidateFunction,
  type JSONSchemaType,
} from './utils/create-ajv.js';
export {
  getSchemaPropertyNames,
  getSchemaPropertyPaths,
  getValuePropertyPaths,
} from './utils/schema-property-paths.js';
export {
  addCoverageEntry,
  getCoverageTotals,
  markCoverageEntry,
  type CoverageCount,
  type CoverageEntries,
  type CoverageEntry,
  type CoverageItem,
  type CoverageTotals,
} from './utils/coverage-entries.js';
export { capitalize } from './utils/capitalize.js';
export { readFileFromUrl } from './utils/read-file-from-url.js';
export { slash } from './utils/slash.js';
export { regexFromString } from './utils/regex-from-string.js';
export { Oas2Types } from './types/oas2.js';
export { Oas3Types } from './types/oas3.js';
export { Oas3_1Types } from './types/oas3_1.js';
export { Oas3_2Types } from './types/oas3_2.js';
export { AsyncApi2Types } from './types/asyncapi2.js';
export { AsyncApi3Types } from './types/asyncapi3.js';
export { Arazzo1Types } from './types/arazzo.js';
export { Arazzo1_1Types, isSelectorObject } from './types/arazzo1_1.js';
export { Overlay1Types } from './types/overlay.js';
export { OpenRpcTypes } from './types/openrpc.js';
export { ConfigTypes, createConfigTypes } from './types/redocly-yaml.js';
export { createEntityTypes } from './types/entity.js';
export { normalizeTypes, type NormalizedNodeType, type NodeType } from './types/index.js';
export { StatsOAS, StatsAsync2, StatsAsync3 } from './rules/other/stats.js';
export {
  loadConfig,
  loadIgnoreConfig,
  createConfig,
  findConfig,
  resolvePlugins,
  resolveModulePath,
  clearPluginsCache,
  getPluginCacheVersion,
  ConfigValidationError,
  type Config,
  type RawUniversalConfig,
  type RawUniversalApiConfig,
  type ResolvedConfig,
  type ResolvedApiConfig,
  type Plugin,
  type RuleConfig,
  type RuleSeverity,
  type IgnoreConfig,
  type ResolveConfig,
} from './config/index.js';
export * from './config/constants.js';
export { initRules } from './config/rules.js';
export {
  Source,
  BaseResolver,
  Document,
  ResolveError,
  resolveDocument,
  makeDocumentFromString,
  type ResolvedRefMap,
} from './resolve.js';
export { YamlParseError } from './errors/yaml-parse-error.js';
export { parseYaml, stringifyYaml } from './js-yaml/index.js';
export {
  unescapePointerFragment,
  parsePointer,
  isRef,
  isRefWithSiblings,
  isMappingRef,
  isAbsoluteUrl,
  isFileUrl,
  getDir,
  resolvePath,
  escapePointerFragment,
  Location,
} from './ref-utils.js';
export { detectSpec, getMajorSpecVersion, getSourceDescriptionType } from './detect-spec.js';
export { getTypes, type SpecVersion, type SpecMajorVersion } from './oas-types.js';
export { isGraphqlRef } from './graphql/detect-graphql.js';
export { isProtoRef } from './grpc/detect-grpc.js';
export { createProtoReader, type ProtoReader } from './grpc/create-proto-reader.js';
export { parseRuntimeExpression } from './runtime-expressions/index.js';
export {
  normalizeVisitors,
  type Oas3Visitor,
  type Oas2Visitor,
  type Async2Visitor,
  type Async3Visitor,
  type Arazzo1Visitor,
  type Overlay1Visitor,
  type OpenRpc1Visitor,
  type Oas3Rule,
  type Oas2Rule,
  type Async2Rule,
  type Async3Rule,
  type Arazzo1Rule,
  type Overlay1Rule,
  type OpenRpc1Rule,
  type Oas3Decorator,
  type Oas2Decorator,
  type Async2Decorator,
  type Async3Decorator,
  type Arazzo1Decorator,
  type Overlay1Decorator,
  type OpenRpc1Decorator,
  type Oas3Decorator as Oas3Preprocessor,
  type Oas2Decorator as Oas2Preprocessor,
  type Async2Decorator as Async2Preprocessor,
  type Async3Decorator as Async3Preprocessor,
  type Arazzo1Decorator as Arazzo1Preprocessor,
  type Overlay1Decorator as Overlay1Preprocessor,
  type OpenRpc1Decorator as OpenRpc1Preprocessor,
} from './visitors.js';
export {
  WalkContext,
  NormalizedProblem,
  ProblemSeverity,
  LineColLocationObject,
  LocationObject,
  Loc,
  walkDocument,
  type UserContext,
  type ResolveResult,
} from './walk.js';
export { getAstNodeByPointer, getLineColLocation, getCodeframe } from './format/codeframes.js';
export {
  formatProblems,
  getTotals,
  xmlEscape,
  type OutputFormat,
  type Totals,
} from './format/format.js';
export { lint, lint as validate, lintDocument, lintFromString, lintConfig } from './lint.js';
export { lintEntityFile, lintEntityWithScorecardLevel, lintSchema } from './lint-entity.js';
export { bundle, bundleFromString } from './bundle/bundle.js';
export {
  bundleDocument,
  type BundleResult,
  type ComponentNamesStrategy,
} from './bundle/bundle-document.js';
export { mapTypeToComponent } from './bundle/bundle-visitor.js';
export { type Assertions, type Assertion } from './rules/common/assertions/index.js';
export { logger, type LoggerInterface } from './logger.js';
export { diffDocuments } from './diff/index.js';
export {
  type Change,
  type DiffNode,
  type DiffResult,
  type DiffSummary,
  type Impact,
  type JudgedChange,
  type LocatedNode,
} from './diff/types.js';
export { impactRank, impacts } from './diff/impact.js';
export { displaySide } from './diff/changes.js';
export { nameOf, typeOf } from './diff/diff-node.js';
export { HandledError, AbortFlowError } from './utils/error.js';
export { isSupportedExtension } from './utils/is-supported-extension.js';
export {
  getOAuth2ValueOptions,
  describeOAuth2ValueOptions,
  type OAuth2ValueOption,
} from './utils/oauth2-value-options.js';
export { isBrowser } from './env.js';
export type { CollectSpecData, Exact } from './utils/types.js';
export type * from './typings/openapi.js';
export type * from './typings/swagger.js';
export type * from './typings/asyncapi3.js';
export type * from './typings/asyncapi2.js';
export type * from './typings/openrpc.js';
export type * from './typings/arazzo.js';
export type {
  StatsAccumulator,
  OASStatsAccumulator,
  AsyncAPIStatsAccumulator,
  StatsName,
} from './typings/common.js';
