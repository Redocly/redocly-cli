import type { ApiConfig, RecheckConfig, RedoclyConfig } from '@redocly/config';
import type { JSONSchema } from 'json-schema-to-ts';

import type {
  Async3DiffRuleId,
  DiffRuleId,
  DiffRuleSets,
  Oas3DiffRuleId,
} from '../diff/rules/index.js';
import type { DiffRule, Impact } from '../diff/types.js';
import type {
  SpecMajorVersion,
  Oas3DecoratorsSet,
  Oas2RuleSet,
  Oas2DecoratorsSet,
  Oas3RuleSet,
  SpecVersion,
  Async2DecoratorsSet,
  Async2RuleSet,
  Async3DecoratorsSet,
  Async3RuleSet,
  Arazzo1RuleSet,
  Arazzo1DecoratorsSet,
  RuleMap,
  Overlay1DecoratorsSet,
  Overlay1RuleSet,
  OpenRpc1RuleSet,
  OpenRpc1DecoratorsSet,
  GraphqlRuleSet,
} from '../oas-types.js';
import type { Location } from '../ref-utils.js';
import type { NodeType } from '../types/index.js';
import type {
  BuiltInOAS2RuleId,
  BuiltInOAS3RuleId,
  BuiltInAsync2RuleId,
  BuiltInAsync3RuleId,
  BuiltInArazzo1RuleId,
  BuiltInOverlay1RuleId,
  BuiltInOpenRpc1RuleId,
  BuiltInGraphqlRuleId,
  BuiltInCommonRuleId,
  BuiltInOas2DecoratorId,
  BuiltInOas3DecoratorId,
} from '../types/redocly-yaml.js';
import type { SkipFunctionContext } from '../visitors.js';
import type { ProblemSeverity, UserContext } from '../walk.js';

export type RuleSeverity = ProblemSeverity | 'off';

export type RuleSettings = { severity: RuleSeverity; message?: string };

export type PreprocessorSeverity = RuleSeverity | 'on';

export type RuleConfig = RuleSeverity | (Partial<RuleSettings> & Record<string, any>);

export type PreprocessorConfig =
  | PreprocessorSeverity
  | ({
      severity?: ProblemSeverity;
    } & Record<string, any>);

export type DecoratorConfig = PreprocessorConfig;

export type RawGovernanceConfig<T extends 'built-in' | undefined = undefined> = {
  extends?: string[];
  plugins?: (string | Plugin)[];

  rules?: RuleMap<BuiltInCommonRuleId, RuleConfig, T>;
  oas2Rules?: RuleMap<BuiltInOAS2RuleId, RuleConfig, T>;
  oas3_0Rules?: RuleMap<
    Exclude<
      BuiltInOAS3RuleId,
      | 'no-example-value-and-externalValue'
      | 'no-mixed-number-range-constraints'
      | 'spec-no-invalid-tag-parents'
      | 'spec-no-invalid-xml-combinations'
      | 'spec-no-invalid-encoding-combinations'
      | 'spec-discriminator-defaultMapping'
      | 'spec-querystring-parameters'
      | 'spec-no-invalid-additionalOperations'
    >,
    RuleConfig,
    T
  >;
  oas3_1Rules?: RuleMap<
    Exclude<
      BuiltInOAS3RuleId,
      | 'no-example-value-and-externalValue'
      | 'nullable-type-sibling'
      | 'spec-no-invalid-tag-parents'
      | 'spec-no-invalid-xml-combinations'
      | 'spec-no-invalid-encoding-combinations'
      | 'spec-discriminator-defaultMapping'
      | 'spec-querystring-parameters'
      | 'spec-no-invalid-additionalOperations'
    >,
    RuleConfig,
    T
  >;
  oas3_2Rules?: RuleMap<
    Exclude<BuiltInOAS3RuleId, 'nullable-type-sibling' | 'no-example-value-and-externalValue'>,
    RuleConfig,
    T
  >;
  async2Rules?: RuleMap<BuiltInAsync2RuleId, RuleConfig, T>;
  async3Rules?: RuleMap<BuiltInAsync3RuleId, RuleConfig, T>;
  arazzo1Rules?: RuleMap<
    Exclude<
      BuiltInArazzo1RuleId,
      | 'no-message-expression-without-asyncapi'
      | 'spec-querystring-parameters'
      | 'spec-step-action-asyncapi'
      | 'spec-step-channelPath-asyncapi'
      | 'spec-step-correlationId-receive'
      | 'spec-step-dependsOn-defined'
      | 'step-dependsOn-unique'
    >,
    RuleConfig,
    T
  >;
  arazzo1_1Rules?: RuleMap<BuiltInArazzo1RuleId, RuleConfig, T>;
  overlay1Rules?: RuleMap<BuiltInOverlay1RuleId, RuleConfig, T>;
  openrpc1Rules?: RuleMap<BuiltInOpenRpc1RuleId, RuleConfig, T>;
  graphqlRules?: RuleMap<BuiltInGraphqlRuleId, RuleConfig, T>;

  preprocessors?: Record<string, DecoratorConfig>;
  oas2Preprocessors?: Record<
    T extends 'built-in' ? BuiltInOas2DecoratorId : string,
    DecoratorConfig
  >;
  oas3_0Preprocessors?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  oas3_1Preprocessors?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  oas3_2Preprocessors?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  async2Preprocessors?: Record<string, PreprocessorConfig>;
  async3Preprocessors?: Record<string, PreprocessorConfig>;
  arazzo1Preprocessors?: Record<string, PreprocessorConfig>;
  arazzo1_1Preprocessors?: Record<string, PreprocessorConfig>;
  overlay1Preprocessors?: Record<string, PreprocessorConfig>;
  openrpc1Preprocessors?: Record<string, PreprocessorConfig>;

  decorators?: Record<string, DecoratorConfig>;
  oas2Decorators?: Record<T extends 'built-in' ? BuiltInOas2DecoratorId : string, DecoratorConfig>;
  oas3_0Decorators?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  oas3_1Decorators?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  oas3_2Decorators?: Record<
    T extends 'built-in' ? BuiltInOas3DecoratorId : string,
    DecoratorConfig
  >;
  async2Decorators?: Record<string, DecoratorConfig>;
  async3Decorators?: Record<string, DecoratorConfig>;
  arazzo1Decorators?: Record<string, DecoratorConfig>;
  arazzo1_1Decorators?: Record<string, DecoratorConfig>;
  overlay1Decorators?: Record<string, DecoratorConfig>;
  openrpc1Decorators?: Record<string, DecoratorConfig>;

  recheck?: RecheckConfig;
  diff?: RuleMap<DiffRuleId, Impact | 'off', T>;
  oas3_0Diff?: RuleMap<Oas3DiffRuleId, Impact | 'off', T>;
  oas3_1Diff?: RuleMap<Oas3DiffRuleId, Impact | 'off', T>;
  oas3_2Diff?: RuleMap<Oas3DiffRuleId, Impact | 'off', T>;
  async3Diff?: RuleMap<Async3DiffRuleId, Impact | 'off', T>;
};

export type ResolvedGovernanceConfig = Omit<RawGovernanceConfig, 'extends' | 'plugins'>;

export type PreprocessorsConfig = {
  oas3?: Oas3DecoratorsSet;
  oas2?: Oas2DecoratorsSet;
  async2?: Async2DecoratorsSet;
  async3?: Async3DecoratorsSet;
  arazzo1?: Arazzo1DecoratorsSet;
  arazzo1_1?: Arazzo1DecoratorsSet;
  overlay1?: Overlay1DecoratorsSet;
  openrpc1?: OpenRpc1DecoratorsSet;
};

export type DecoratorsConfig = {
  oas3?: Oas3DecoratorsSet;
  oas2?: Oas2DecoratorsSet;
  async2?: Async2DecoratorsSet;
  async3?: Async3DecoratorsSet;
  arazzo1?: Arazzo1DecoratorsSet;
  arazzo1_1?: Arazzo1DecoratorsSet;
  overlay1?: Overlay1DecoratorsSet;
  openrpc1?: OpenRpc1DecoratorsSet;
};

export type TypesExtensionFn = (
  types: Record<string, NodeType>,
  oasVersion: SpecVersion
) => Record<string, NodeType>;

export type TypeExtensionsConfig = Partial<Record<SpecMajorVersion, TypesExtensionFn>>;

export type RulesConfig<T> = {
  oas3?: Oas3RuleSet<T>;
  oas2?: Oas2RuleSet<T>;
  async2?: Async2RuleSet<T>;
  async3?: Async3RuleSet<T>;
  arazzo1?: Arazzo1RuleSet<T>;
  arazzo1_1?: Arazzo1RuleSet<T>;
  overlay1?: Overlay1RuleSet<T>;
  openrpc1?: OpenRpc1RuleSet<T>;
  graphql?: GraphqlRuleSet<T>;
};

export type CustomRulesConfig = RulesConfig<undefined>;

export type DiffRulesConfig<T> = {
  [Family in keyof DiffRuleSets]?: RuleMap<keyof DiffRuleSets[Family] & string, DiffRule, T>;
};

export type AssertionContext = Partial<UserContext> & SkipFunctionContext & { node: any };
export type AssertionFnContext = AssertionContext & { baseLocation: Location; rawValue?: any };

export type AssertResult = { message?: string; location?: Location };
export type CustomFunction = (
  value: any,
  options: unknown,
  ctx: AssertionFnContext
) => AssertResult[];

export type AssertionsConfig = Record<string, CustomFunction>;

export type Plugin<T = undefined> = {
  id: string;

  configs?: Record<string, RawGovernanceConfig>;
  rules?: RulesConfig<T>;
  assertions?: AssertionsConfig;
  preprocessors?: PreprocessorsConfig;
  decorators?: DecoratorsConfig;
  diff?: DiffRulesConfig<T>;
  typeExtension?: TypeExtensionsConfig;

  // Realm properties
  path?: string;
  absolutePath?: string;
  processContent?: (actions: any, content: any) => Promise<void> | void;
  afterRoutesCreated?: (actions: any, content: any) => Promise<void> | void;
  loaders?: Record<
    string,
    (path: string, context: any, reportError: (error: Error) => void) => Promise<unknown>
  >;
  requiredEntitlements?: string[];
  ssoConfigSchema?: JSONSchema;
  redoclyConfigSchema?: JSONSchema;
  ejectIgnore?: string[];
};

type PluginCreatorOptions = {
  contentDir: string;
};

export type PluginCreator = (options: PluginCreatorOptions) => Plugin | Promise<Plugin>;

export type ImportedPlugin =
  // ES Modules
  | {
      default?: PluginCreator;
    }
  // CommonJS
  | PluginCreator
  // Deprecated format
  | Plugin;

export type ResolveHeader =
  | {
      name: string;
      envVariable?: undefined;
      value: string;
      matches: string;
    }
  | {
      name: string;
      value?: undefined;
      envVariable: string;
      matches: string;
    };

export type RawResolveConfig = {
  http?: Partial<HttpResolveConfig>;
  doNotResolveExamples?: boolean;
};

export type HttpResolveConfig = {
  headers: ResolveHeader[];
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  customFetch?: Function;
};

export type ResolveConfig = {
  http: HttpResolveConfig;
};

export type Telemetry = 'on' | 'off';

export type ClientGeneratorConfig = Record<string, unknown>;

export type ClientGeneratorApiConfig = {
  client?: ClientGeneratorConfig;
  clientOutput?: string;
};

export type RawUniversalApiConfig = ApiConfig &
  RawGovernanceConfig &
  ClientGeneratorApiConfig & {
    plugins?: (string | Plugin)[];
  };

export type ResolvedApiConfig = ApiConfig &
  Required<ResolvedGovernanceConfig> &
  ClientGeneratorApiConfig;

export type RawUniversalConfig = Omit<RedoclyConfig, 'apis' | 'plugins'> &
  RawGovernanceConfig & {
    plugins?: (string | Plugin)[];
    apis?: Record<string, RawUniversalApiConfig>;
    client?: ClientGeneratorConfig;
    resolve?: RawResolveConfig;
    telemetry?: Telemetry;
  };

export type ResolvedConfig = Omit<RawUniversalConfig, 'apis' | 'plugins'> &
  ResolvedGovernanceConfig & {
    apis?: Record<string, ResolvedApiConfig>;
    plugins?: string[];
    /** Per-api keys, present after `forAlias` flattens an api entry into the root shape. */
    clientOutput?: string;
    overlays?: string[];
  };

export type IgnoreConfig = Record<string, Record<string, Set<string>>>;

export type IgnoreFileContent = Record<string, Record<string, string[]>>;
