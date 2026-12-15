import { CONFIG_NODE_TYPE_NAMES, rootRedoclyConfigSchema } from '@redocly/config';
import type { JSONSchema } from 'json-schema-to-ts';
import path from 'node:path';

import type { Config, RawGovernanceConfig } from '../config/index.js';
import { impacts } from '../diff/impact.js';
import { diffRuleIds } from '../diff/rules/index.js';
import { graphqlNodeKinds } from '../graphql/node-kinds.js';
import { specVersions, getTypes } from '../oas-types.js';
import { isAbsoluteUrl } from '../ref-utils.js';
import { normalizeTypes } from '../types/index.js';
import { isCustomRuleId } from '../utils/is-custom-rule-id.js';
import { omit } from '../utils/omit.js';
import { listOf, mapOf, type NodeType, type PropType } from './index.js';
import { getNodeTypesFromJSONSchema } from './json-schema-adapter.js';
import { Oas3_1Types } from './oas3_1.js';

const builtInOAS2Rules = [
  'info-contact',
  'operation-operationId',
  'tag-description',
  'tags-alphabetical',
  'info-license-strict',
  'info-license',
  'no-ambiguous-paths',
  'no-duplicated-enum-values',
  'no-enum-type-mismatch',
  'no-unsafe-markdown',
  'no-http-verbs-in-paths',
  'no-identical-paths',
  'no-invalid-parameter-examples',
  'no-invalid-schema-examples',
  'no-path-trailing-slash',
  'operation-2xx-response',
  'operation-4xx-response',
  'operation-description',
  'operation-operationId-unique',
  'operation-operationId-url-safe',
  'operation-parameters-unique',
  'operation-singular-tag',
  'operation-summary',
  'operation-tag-defined',
  'parameter-description',
  'path-declaration-must-exist',
  'path-http-verbs-order',
  'path-not-include-query',
  'path-params-defined',
  'path-parameters-defined',
  'path-segment-plural',
  'paths-kebab-case',
  'request-contains-parameter',
  'required-string-property-missing-min-length',
  'response-contains-header',
  'scalar-property-missing-example',
  'security-defined',
  'security-scopes-defined',
  'spec-strict-refs',
  'no-required-schema-properties-undefined',
  'no-schema-type-mismatch',
  'boolean-parameter-prefixes',
  'request-mime-type',
  'response-contains-property',
  'response-mime-type',
  'no-duplicated-tag-names',
  'spec-ref-siblings',
] as const;
export type BuiltInOAS2RuleId = (typeof builtInOAS2Rules)[number];

const builtInOAS3Rules = [
  'info-contact',
  'operation-operationId',
  'tag-description',
  'tags-alphabetical',
  'info-license-strict',
  'info-license',
  'no-ambiguous-paths',
  'no-duplicated-enum-values',
  'no-enum-type-mismatch',
  'no-unsafe-markdown',
  'no-http-verbs-in-paths',
  'no-identical-paths',
  'no-invalid-parameter-examples',
  'no-invalid-schema-examples',
  'no-path-trailing-slash',
  'operation-2xx-response',
  'operation-4xx-response',
  'operation-description',
  'operation-operationId-unique',
  'operation-operationId-url-safe',
  'operation-parameters-unique',
  'operation-singular-tag',
  'operation-summary',
  'operation-tag-defined',
  'parameter-description',
  'path-declaration-must-exist',
  'path-http-verbs-order',
  'path-not-include-query',
  'path-params-defined',
  'path-parameters-defined',
  'path-segment-plural',
  'paths-kebab-case',
  'request-contains-parameter',
  'required-string-property-missing-min-length',
  'response-contains-header',
  'scalar-property-missing-example',
  'security-defined',
  'security-scopes-defined',
  'spec-strict-refs',
  'no-required-schema-properties-undefined',
  'no-schema-type-mismatch',
  'boolean-parameter-prefixes',
  'component-name-unique',
  'no-empty-servers',
  'no-example-value-and-externalValue',
  'no-illogical-composition-keywords',
  'no-invalid-media-type-examples',
  'no-server-example.com',
  'no-server-trailing-slash',
  'no-server-variables-empty-enum',
  'no-undefined-server-variable',
  'no-unused-components',
  'no-mixed-number-range-constraints',
  'operation-4xx-problem-details-rfc7807',
  'request-mime-type',
  'response-contains-property',
  'response-mime-type',
  'spec-components-invalid-map-name',
  'array-parameter-serialization',
  'no-duplicated-tag-names',
  'nullable-type-sibling',
  'spec-no-invalid-tag-parents',
  'spec-no-invalid-xml-combinations',
  'spec-no-invalid-encoding-combinations',
  'spec-no-invalid-parameter-combinations',
  'spec-discriminator-defaultMapping',
  'spec-example-values',
  'spec-no-invalid-additionalOperations',
  'spec-querystring-parameters',
  'spec-ref-siblings',
] as const;
export type BuiltInOAS3RuleId = (typeof builtInOAS3Rules)[number];

const builtInAsync2Rules = [
  'info-contact',
  'info-license-strict',
  'operation-operationId',
  'security-defined',
  'tag-description',
  'tags-alphabetical',
  'channels-kebab-case',
  'no-channel-trailing-slash',
  'no-duplicated-tag-names',
  'no-required-schema-properties-undefined',
  'no-duplicated-enum-values',
  'no-enum-type-mismatch',
  'no-unsafe-markdown',
  'no-mixed-number-range-constraints',
  'no-schema-type-mismatch',
  'spec-ref-siblings',
  'security-scopes-defined',
] as const;
export type BuiltInAsync2RuleId = (typeof builtInAsync2Rules)[number];

const builtInAsync3Rules = [
  'info-contact',
  'info-license-strict',
  'operation-operationId',
  'security-defined',
  'tag-description',
  'tags-alphabetical',
  'channels-kebab-case',
  'no-channel-trailing-slash',
  'no-duplicated-tag-names',
  'no-required-schema-properties-undefined',
  'no-duplicated-enum-values',
  'no-enum-type-mismatch',
  'no-unsafe-markdown',
  'no-mixed-number-range-constraints',
  'no-schema-type-mismatch',
  'spec-ref-siblings',
  'security-scopes-defined',
] as const;
export type BuiltInAsync3RuleId = (typeof builtInAsync3Rules)[number];

const builtInArazzo1Rules = [
  'sourceDescription-type',
  'workflowId-unique',
  'stepId-unique',
  'sourceDescription-name-unique',
  'sourceDescriptions-not-empty',
  'spec-action-mutually-exclusive-fields',
  'spec-action-stepId-defined',
  'spec-action-workflowId-defined',
  'spec-no-invalid-jsonpath-expressions',
  'spec-no-invalid-runtime-expressions',
  'spec-outputs-invalid-map-name',
  'spec-reusableObject-reference-defined',
  'spec-sourceDescriptions-defined',
  'spec-querystring-parameters',
  'spec-step-action-asyncapi',
  'spec-step-channelPath-asyncapi',
  'spec-step-correlationId-receive',
  'spec-step-dependsOn-defined',
  'spec-step-mutually-exclusive-fields',
  'spec-step-operationId-resolved',
  'spec-step-parameters-in-required',
  'spec-step-workflowId-defined',
  'workflow-dependsOn',
  'outputs-defined',
  'parameters-unique',
  'step-dependsOn-unique',
  'step-onSuccess-unique',
  'step-onFailure-unique',
  'requestBody-replacements-unique',
  'no-step-requestBody-with-workflowId',
  'no-message-expression-without-asyncapi',
  'no-criteria-xpath',
  'criteria-unique',
  'no-x-security-scheme-name-without-openapi',
  'x-security-scheme-required-values',
  'no-x-security-both-scheme-and-scheme-name',
  'no-required-schema-properties-undefined',
  'no-duplicated-enum-values',
  'no-enum-type-mismatch',
  'no-unsafe-markdown',
  'no-mixed-number-range-constraints',
  'no-schema-type-mismatch',
  'x-security-scheme-name-reference',
] as const;
export type BuiltInArazzo1RuleId = (typeof builtInArazzo1Rules)[number];

const builtInOverlay1Rules = ['info-contact', 'spec-ref-siblings'] as const;
export type BuiltInOverlay1RuleId = (typeof builtInOverlay1Rules)[number];

const builtInOpenRpc1Rules = [
  'info-contact',
  'info-license',
  'no-unused-components',
  'spec-no-duplicated-method-params',
  'spec-no-required-params-after-optional',
  'spec-ref-siblings',
] as const;
export type BuiltInOpenRpc1RuleId = (typeof builtInOpenRpc1Rules)[number];

const builtInGraphqlRules = ['no-unused-types', 'type-description'] as const;
export type BuiltInGraphqlRuleId = (typeof builtInGraphqlRules)[number];

const builtInCommonRules = ['struct', 'no-unresolved-refs'] as const;
export type BuiltInCommonRuleId = (typeof builtInCommonRules)[number];

const builtInRules = [
  ...builtInOAS2Rules,
  ...builtInOAS3Rules,
  ...builtInAsync2Rules,
  ...builtInAsync3Rules,
  ...builtInArazzo1Rules,
  ...builtInOverlay1Rules,
  ...builtInOpenRpc1Rules,
  ...builtInGraphqlRules,
  ...builtInCommonRules,
] as const;
type BuiltInRuleId = (typeof builtInRules)[number];

const builtInOas2Decorators = [
  'operation-description-override',
  'tag-description-override',
  'info-description-override',
  'info-override',
  'remove-x-internal',
  'filter-in',
  'filter-out',
  'remove-unused-components',
] as const;
export type BuiltInOas2DecoratorId = (typeof builtInOas2Decorators)[number];

const builtInOas3Decorators = [
  'operation-description-override',
  'tag-description-override',
  'info-description-override',
  'info-override',
  'remove-x-internal',
  'filter-in',
  'filter-out',
  'media-type-examples-override',
  'remove-unused-components',
] as const;
export type BuiltInOas3DecoratorId = (typeof builtInOas3Decorators)[number];

const builtInDecorators = [...builtInOas3Decorators, ...builtInOas2Decorators] as const;
type BuiltInDecoratorId = (typeof builtInDecorators)[number];

const configGovernanceProperties: Record<
  Exclude<keyof RawGovernanceConfig, 'recheck'>,
  NodeType['properties'][string]
> = {
  extends: {
    name: 'Extends',
    properties: {},
    items: (node) => {
      // check if it's preset name
      if (typeof node === 'string' && !isAbsoluteUrl(node) && !path.extname(node)) {
        return { type: 'string' };
      }
      return {
        ...ConfigGovernance,
        directResolveAs: { name: 'ConfigGovernance', ...ConfigGovernance },
      };
    },
    description: 'Use extends to inherit rules and their configurations from other rulesets.',
    documentationLink: 'https://redocly.com/docs/cli/configuration/reference/extends#extends',
  } as PropType,
  plugins: { type: 'array', items: { type: 'string' } },

  rules: 'Rules',
  oas2Rules: 'Rules',
  oas3_0Rules: 'Rules',
  oas3_1Rules: 'Rules',
  oas3_2Rules: 'Rules',
  async2Rules: 'Rules',
  async3Rules: 'Rules',
  arazzo1Rules: 'Rules',
  arazzo1_1Rules: 'Rules',
  overlay1Rules: 'Rules',
  openrpc1Rules: 'Rules',
  graphqlRules: 'Rules',
  preprocessors: 'Preprocessors',
  oas2Preprocessors: 'Preprocessors',
  oas3_0Preprocessors: 'Preprocessors',
  oas3_1Preprocessors: 'Preprocessors',
  oas3_2Preprocessors: 'Preprocessors',
  async2Preprocessors: 'Preprocessors',
  async3Preprocessors: 'Preprocessors',
  arazzo1Preprocessors: 'Preprocessors',
  arazzo1_1Preprocessors: 'Preprocessors',
  overlay1Preprocessors: 'Preprocessors',
  openrpc1Preprocessors: 'Preprocessors',
  decorators: 'Decorators',
  oas2Decorators: 'Decorators',
  oas3_0Decorators: 'Decorators',
  oas3_1Decorators: 'Decorators',
  oas3_2Decorators: 'Decorators',
  async2Decorators: 'Decorators',
  async3Decorators: 'Decorators',
  arazzo1Decorators: 'Decorators',
  arazzo1_1Decorators: 'Decorators',
  overlay1Decorators: 'Decorators',
  openrpc1Decorators: 'Decorators',

  diff: 'DiffRules',
  oas3_0Diff: 'DiffRules',
  oas3_1Diff: 'DiffRules',
  oas3_2Diff: 'DiffRules',
  async3Diff: 'DiffRules',
};

const ConfigGovernance: NodeType = {
  properties: configGovernanceProperties,
};

const createConfigRoot = (nodeTypes: Record<string, NodeType>): NodeType => ({
  ...nodeTypes.rootRedoclyConfigSchema,
  properties: {
    ...nodeTypes.rootRedoclyConfigSchema.properties,
    ...ConfigGovernance.properties,
    apis: 'ConfigApis', // Override apis with internal format
    // TODO: move `client` into the Redocly config schema (@redocly/config).
    client: 'Client',
    telemetry: { enum: ['on', 'off'] },
    resolve: {
      properties: {
        http: 'ConfigHTTP',
        doNotResolveExamples: { type: 'boolean' },
      },
    },
  },
});

const ConfigApis: NodeType = {
  properties: {},
  additionalProperties: 'ConfigApisProperties',
  description:
    'The `apis` configuration section is used when a project contains multiple API descriptions to set up different rules and settings for individual APIs. It allows defining specific configurations for each API, which must be identified by a unique name.',
  documentationLink: 'https://redocly.com/docs/cli/configuration/reference/apis',
};

const createConfigApisProperties = (nodeTypes: Record<string, NodeType>): NodeType => ({
  ...nodeTypes['rootRedoclyConfigSchema.apis_additionalProperties'],
  properties: {
    ...nodeTypes['rootRedoclyConfigSchema.apis_additionalProperties']?.properties,
    // plugins are not allowed in apis, and diff compares two apis, so it is configured once.
    ...omit(ConfigGovernance.properties, [
      'plugins',
      'diff',
      'oas3_0Diff',
      'oas3_1Diff',
      'oas3_2Diff',
      'async3Diff',
    ]),
    // TODO: move `client` and `clientOutput` into the Redocly config schema (@redocly/config).
    client: 'Client',
    clientOutput: { type: 'string', format: 'uri-reference' },
  },
});

const ConfigHTTP: NodeType = {
  properties: {
    headers: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
  },
};

const Client: NodeType = {
  properties: {
    generators: { type: 'array', items: { type: 'string' } },
    argsStyle: { enum: ['flat', 'grouped'] },
    serverUrl: { type: 'string' },
    outputMode: { enum: ['single', 'split'] },
    runtime: { enum: ['inline', 'module'] },
    importExt: { enum: ['js', 'ts'] },
    goPackage: { type: 'string' },
    cliOutput: { type: 'string', format: 'uri-reference' },
    errorMode: { enum: ['throw', 'result'] },
    dateType: { enum: ['string', 'Date'] },
    mockData: { enum: ['static', 'faker'] },
    mockSeed: { type: 'number' },
    queryKeyPrefix: { type: 'string' },
    telemetry: { enum: ['on', 'off'] },
    codeSamples: { type: 'boolean' },
    docs: { type: 'boolean' },
    docsFrontmatter: { type: 'boolean' },
    setup: { type: 'string', format: 'uri-reference' },
    options: mapOf('ClientGeneratorOptions'),
    pagination: 'ClientPagination',
  },
};

// Options a generator declares itself, so the vocabulary is the generator's, not ours;
// `generate-client` validates each block against the schema its generator declares.
const ClientGeneratorOptions: NodeType = {
  properties: {},
  additionalProperties: {},
};
const ClientPaginationRule: NodeType = {
  properties: {
    style: { enum: ['cursor', 'offset', 'page', 'link', 'body-link'] },
    cursorParam: { type: 'string' },
    nextCursor: { type: 'string' },
    hasMore: { type: 'string' },
    offsetParam: { type: 'string' },
    nextLink: { type: 'string' },
    limitParam: { type: 'string' },
    items: { type: 'string' },
  },
};

const ClientPagination: NodeType = {
  properties: {
    ...ClientPaginationRule.properties,
    exclude: { type: 'array', items: { type: 'string' } },
    operations: mapOf('ClientPaginationRule'),
  },
};

const Rules: NodeType = {
  properties: {},
  description:
    'The rules configuration blocks set up linting rules and their severity. You can configure built-in rules, add configurable rules, and rules from plugins.',
  documentationLink: 'https://redocly.com/docs/cli/configuration/reference/rules#rules',
  deprecatedProperties: {
    'no-example-value-and-externalValue': { replacement: 'spec-example-values' },
  },
  additionalProperties: (value: unknown, key: string) => {
    if (key.startsWith('rule/')) {
      if (typeof value === 'string') {
        return { enum: ['error', 'warn', 'off'] };
      } else {
        return 'ConfigurableRule';
      }
    } else if (builtInRules.includes(key as BuiltInRuleId)) {
      if (typeof value === 'string') {
        return { enum: ['error', 'warn', 'off'] };
      } else {
        return 'BuiltinRule';
      }
    } else if (isCustomRuleId(key)) {
      if (typeof value === 'string') {
        return { enum: ['error', 'warn', 'off'] };
      } else {
        return 'CustomRule';
      }
    } else if (key === 'metadata-schema' || key === 'custom-fields-schema') {
      return 'Schema';
    }
    // Otherwise is considered as invalid
    return;
  },
};

const DiffRules: NodeType = {
  properties: {},
  description:
    'The `diff` block sets the semver impact of each diff rule: `off`, `patch`, `minor`, or `major`.',
  additionalProperties: (_value: unknown, key: string) =>
    diffRuleIds.includes(key) || isCustomRuleId(key) ? { enum: ['off', ...impacts] } : undefined,
};

const BuiltinRule: NodeType = {
  properties: {
    severity: { enum: ['error', 'warn', 'off'] },
  },
  additionalProperties: {},
  required: ['severity'],
  description:
    'Built-in rules are the default linting rules included with Redocly CLI. They enforce widely accepted API design standards and best practices. Each built-in rule has a default severity of error, but you can change the severity or turn off any built-in rule in your configuration file.',
  documentationLink: 'https://redocly.com/docs/cli/rules/built-in-rules',
};

const CustomRule: NodeType = {
  properties: {
    severity: { enum: ['error', 'warn', 'off'] },
  },
  additionalProperties: {},
  required: ['severity'],
  description: 'Custom rules are defined by users via plugins.',
  documentationLink: 'https://redocly.com/docs/cli/custom-plugins/custom-rules',
};

const Decorators: NodeType = {
  properties: {},
  description:
    'Decorators define transformations that can be applied to the API document during the bundle step.',
  documentationLink: 'https://redocly.com/docs/cli/configuration/reference/decorators',
  additionalProperties: (value: unknown, key: string) => {
    if (builtInDecorators.includes(key as BuiltInDecoratorId)) {
      if (typeof value === 'string') {
        return { type: 'string' };
      } else {
        return decoratorsWithFiles[key] ?? 'BuiltinDecorator';
      }
    } else if (isCustomRuleId(key)) {
      if (typeof value === 'string') {
        return { type: 'string' };
      } else {
        return 'CustomDecorator';
      }
    }
    // Otherwise is considered as invalid
    return;
  },
};

const BuiltinDecorator: NodeType = {
  properties: {},
  additionalProperties: {},
  description: 'Built-in decorators are the default decorators included with Redocly CLI.',
  documentationLink: 'https://redocly.com/docs/cli/decorators#list-of-decorators',
};

const decoratorFilePath = { type: 'string', format: 'uri-reference' } as const;

const DecoratorFilePaths: NodeType = {
  properties: {},
  additionalProperties: decoratorFilePath,
};

const InfoDescriptionOverride: NodeType = {
  ...BuiltinDecorator,
  properties: { filePath: decoratorFilePath },
};

const TagDescriptionOverride: NodeType = {
  ...BuiltinDecorator,
  properties: { tagNames: 'DecoratorFilePaths' },
};

const OperationDescriptionOverride: NodeType = {
  ...BuiltinDecorator,
  properties: { operationIds: 'DecoratorFilePaths' },
};

const MediaTypeExamplesOverride: NodeType = {
  ...BuiltinDecorator,
  properties: { operationIds: mapOf('MediaTypeExamplesOverrideOperation') },
};

const MediaTypeExamplesOverrideOperation: NodeType = {
  properties: {
    request: 'DecoratorFilePaths',
    responses: mapOf('DecoratorFilePaths'),
  },
  additionalProperties: {},
};

// the built-in decorators whose options hold file paths
const decoratorsWithFiles: Record<string, string> = {
  'info-description-override': 'InfoDescriptionOverride',
  'tag-description-override': 'TagDescriptionOverride',
  'operation-description-override': 'OperationDescriptionOverride',
  'media-type-examples-override': 'MediaTypeExamplesOverride',
};

const CustomDecorator: NodeType = {
  properties: {},
  additionalProperties: {},
  description: 'Custom decorators are defined by users via plugins.',
  documentationLink: 'https://redocly.com/docs/cli/custom-plugins/custom-decorators',
};

const Preprocessors: NodeType = {
  properties: {},
  description:
    'Preprocessors define transformations that can be applied to the API document before bundling.',
  documentationLink: 'https://redocly.com/docs/cli/configuration/reference/preprocessors',
  additionalProperties: (value: unknown, key: string) => {
    if (builtInDecorators.includes(key as BuiltInDecoratorId)) {
      if (typeof value === 'string') {
        return { type: 'string' };
      } else {
        return decoratorsWithFiles[key] ?? 'BuiltinPreprocessor';
      }
    } else if (isCustomRuleId(key)) {
      if (typeof value === 'string') {
        return { type: 'string' };
      } else {
        return 'CustomPreprocessor';
      }
    }
    // Otherwise is considered as invalid
    return;
  },
};

const BuiltinPreprocessor: NodeType = {
  properties: {},
  additionalProperties: {},
  description:
    'Built-in preprocessors are the default preprocessors included with Redocly CLI. The available options are the same for decorators and preprocessors.',
  documentationLink: 'https://redocly.com/docs/cli/decorators#list-of-decorators',
};

const CustomPreprocessor: NodeType = {
  properties: {},
  additionalProperties: {},
  description:
    'Custom preprocessors are defined by users via plugins. The available options are the same for decorators and preprocessors.',
  documentationLink: 'https://redocly.com/docs/cli/custom-plugins/custom-decorators',
};

function createAssertionDefinitionSubject(nodeNames: string[]): NodeType {
  return {
    properties: {
      type: {
        enum: [...new Set(['any', ...nodeNames, 'SpecExtension'])],
        description: 'REQUIRED. Locates the API node type that the lint command evaluates.',
        documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#subject-object',
      },
      property: (value: unknown) => {
        if (Array.isArray(value)) {
          return {
            type: 'array',
            items: { type: 'string' },
            description:
              'Property name corresponding to the API node type. If a list of properties is provided, assertions evaluate against each property in the sequence. If not provided (or null), assertions evaluate against the key names for the subject node type.',
            documentationLink:
              'https://redocly.com/docs/cli/rules/configurable-rules#property-example',
          };
        } else if (value === null) {
          return null;
        } else {
          return {
            type: 'string',
            description:
              'Property name corresponding to the API node type. If a list of properties is provided, assertions evaluate against each property in the sequence. If not provided (or null), assertions evaluate against the key names for the subject node type.',
            documentationLink:
              'https://redocly.com/docs/cli/rules/configurable-rules#property-example',
          };
        }
      },
      filterInParentKeys: {
        type: 'array',
        items: { type: 'string' },
        description: `The name of the subject's parent key that locates where assertions run. An example value given the subject Operation could be filterInParentKeys: [get, put] means that only GET and PUT operations are evaluated for the assertions.`,
        documentationLink:
          'https://redocly.com/docs/cli/rules/configurable-rules#mutuallyrequired-example',
      },
      filterOutParentKeys: {
        type: 'array',
        items: { type: 'string' },
        description: `The name of the subject's parent key that excludes where assertions run. An example value given the subject Operation could be filterOutParentKeys: [delete] means that all operations except DELETE operations are evaluated for the assertions.`,
      },
      matchParentKeys: {
        type: 'string',
        description: `Applies a regex pattern to the subject's parent keys to determine where assertions run. An example value given the subject Operation could be matchParentKeys: /^p/ means that POST, PUT, and PATCH operations are evaluated for the assertions.`,
      },
    },
    required: ['type'],
    description:
      'REQUIRED. Narrows the subject further by specifying its type, and optionally property, filterParentKeys, etc.',
    documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#subject-object',
  };
}

function createScorecardLevelsItems(nodeTypes: Record<string, NodeType>): NodeType {
  return {
    ...nodeTypes[CONFIG_NODE_TYPE_NAMES.ScorecardClassicLevel],
    properties: {
      ...nodeTypes[CONFIG_NODE_TYPE_NAMES.ScorecardClassicLevel]?.properties,
      ...configGovernanceProperties,
    },
  };
}

const Assertions: NodeType = {
  properties: {
    enum: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Asserts a value is within a predefined list of values. Providing a single value in a list is an equality check.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#enum-example',
    },
    pattern: {
      type: 'string',
      description: 'Asserts a value matches a regex pattern.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#pattern-example',
    },
    notPattern: {
      type: 'string',
      description: `Asserts a value doesn't match a regex pattern.`,
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#notpattern-example',
    },
    casing: {
      enum: [
        'camelCase',
        'kebab-case',
        'snake_case',
        'PascalCase',
        'MACRO_CASE',
        'COBOL-CASE',
        'flatcase',
      ],
      description:
        'Asserts a casing style. Supported styles are: camelCase, kebab-case, snake_case, PascalCase, MACRO_CASE, COBOL-CASE, flatcase.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#casing-example',
    },
    mutuallyExclusive: {
      type: 'array',
      items: { type: 'string' },
      description: 'Asserts that listed properties (key names only) are mutually exclusive.',
      documentationLink:
        'https://redocly.com/docs/cli/rules/configurable-rules#mutuallyexclusive-example',
    },
    mutuallyRequired: {
      type: 'array',
      items: { type: 'string' },
      description: 'Asserts that listed properties (key names only) are mutually required.',
      documentationLink:
        'https://redocly.com/docs/cli/rules/configurable-rules#mutuallyrequired-example',
    },
    required: {
      type: 'array',
      items: { type: 'string' },
      description: 'Asserts all listed values are defined.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#required-example',
    },
    requireAny: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Asserts that at least one of the listed properties (key names only) is defined. ',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#requireany-example',
    },
    contains: {
      type: 'array',
      items: { type: 'string' },
      description: 'Asserts that all listed strings are included in the value array.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#contains-example',
    },
    disallowed: {
      type: 'array',
      items: { type: 'string' },
      description: 'Asserts all listed values are not defined.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#disallowed-example',
    },
    defined: {
      type: 'boolean',
      description: 'Asserts a property is defined.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#defined-example',
    },
    nonEmpty: {
      type: 'boolean',
      description: 'Asserts a property is not empty.',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#nonempty-example',
    },
    minLength: {
      type: 'integer',
      description: 'Asserts a minimum length (inclusive) of a string or list (array).',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#minlength-example',
    },
    maxLength: {
      type: 'integer',
      description: 'Asserts a maximum length (inclusive) of a string or list (array).',
      documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#maxlength-example',
    },
    schema: 'Schema',
    ref: (value: string | boolean) =>
      typeof value === 'string'
        ? {
            type: 'string',
            description: `Asserts a reference object presence in object's property. A boolean value of true means the property has a $ref defined. A boolean value of false means the property has not defined a $ref (it has an in-place value). A string value means that the $ref is defined and the unresolved value must match the pattern (for example, '/paths/.*.yaml$/').`,
            documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#ref-example',
          }
        : {
            type: 'boolean',
            description: `Asserts a reference object presence in object's property. A boolean value of true means the property has a $ref defined. A boolean value of false means the property has not defined a $ref (it has an in-place value). A string value means that the $ref is defined and the unresolved value must match the pattern (for example, '/paths/.*.yaml$/').`,
            documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#ref-example',
          },
    const: (value: string | boolean | number) => {
      if (typeof value === 'string') {
        return {
          type: 'string',
          description:
            'Asserts equality of a value. The behavior is the same as the enum assertion with exactly one value.',
          documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#const-example',
        };
      }
      if (typeof value === 'number') {
        return {
          type: 'number',
          description:
            'Asserts equality of a value. The behavior is the same as the enum assertion with exactly one value.',
          documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#const-example',
        };
      }
      if (typeof value === 'boolean') {
        return {
          type: 'boolean',
          description:
            'Asserts equality of a value. The behavior is the same as the enum assertion with exactly one value.',
          documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#const-example',
        };
      } else {
        return;
      }
    },
  },
  additionalProperties: (_value: unknown, key: string) => {
    if (/^\w+\/\w+$/.test(key)) return {};
    return;
  },
  description: 'A minimum of one assertion property is required to be defined.',
  documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#assertion-object',
};

const Where: NodeType = {
  properties: {
    subject: 'Subject',
    assertions: 'Assertions',
  },
  required: ['subject', 'assertions'],
  description:
    'The where object is part of a where list which must be defined in order from the root node. Each node can only be used in one where object for each assertion. Each subsequent node must be a descendant of the previous one. Rules that use multiple where objects must target each one on a different node. However, the same node could be used in the last where object and in the root subject object. Nodes may be skipped in between the subject node types of the where list and those defined in the root subject type.',
  documentationLink: 'https://redocly.com/docs/cli/rules/configurable-rules#where-object',
};

const ConfigurableRule: NodeType = {
  properties: {
    subject: 'Subject',
    assertions: 'Assertions',
    where: listOf('Where'),
    message: { type: 'string' },
    suggest: { type: 'array', items: { type: 'string' } },
    reference: { type: 'string' },
    severity: { enum: ['error', 'warn', 'off'] },
  },
  required: ['subject', 'assertions'],
  description:
    'Configurable rule definitions enforce your custom API design standards. Add or edit your configurable rules in the configuration file. A configurable rule is a rule that starts with a rule/ prefix followed by a unique rule name. Rule names display in the lint log if the assertions fail. More than one configurable rule may be defined, and any configurable rule may have multiple assertions.',
  documentationLink:
    'https://redocly.com/docs/cli/rules/configurable-rules#configurable-rule-object',
};

export function createConfigTypes(extraSchemas: JSONSchema, config?: Config) {
  const nodeNames = specVersions.flatMap((version) => {
    const baseTypes = getTypes(version);
    const types = config ? config.extendTypes(baseTypes, version) : baseTypes;
    return Object.keys(types);
  });
  // Create types based on external schemas
  const { ctx: nodeTypes } = getNodeTypesFromJSONSchema('rootRedoclyConfigSchema', extraSchemas);

  return {
    ...CoreConfigTypes,
    ConfigRoot: createConfigRoot(nodeTypes), // This is the REAL config root type
    ConfigApisProperties: createConfigApisProperties(nodeTypes),
    Subject: createAssertionDefinitionSubject([...nodeNames, ...graphqlNodeKinds]),
    ...nodeTypes,
    [CONFIG_NODE_TYPE_NAMES.ScorecardClassicLevel]: createScorecardLevelsItems(nodeTypes),
  };
}

const CoreConfigTypes: Record<string, NodeType> = {
  ConfigurableRule,
  ConfigApis,
  ConfigGovernance,
  ConfigHTTP,
  Client,
  ClientGeneratorOptions,
  ClientPagination,
  ClientPaginationRule,
  Where,
  BuiltinRule,
  CustomRule,
  BuiltinDecorator,
  DecoratorFilePaths,
  InfoDescriptionOverride,
  TagDescriptionOverride,
  OperationDescriptionOverride,
  MediaTypeExamplesOverride,
  MediaTypeExamplesOverrideOperation,
  CustomDecorator,
  BuiltinPreprocessor,
  CustomPreprocessor,
  Schema: Oas3_1Types.Schema,
  SchemaProperties: Oas3_1Types.SchemaProperties,
  PatternProperties: Oas3_1Types.PatternProperties,
  NamedSchemas: Oas3_1Types.NamedSchemas,
  DependentRequired: Oas3_1Types.DependentRequired,
  Discriminator: Oas3_1Types.Discriminator,
  DiscriminatorMapping: Oas3_1Types.DiscriminatorMapping,
  ExternalDocs: Oas3_1Types.ExternalDocs,
  Xml: Oas3_1Types.Xml,
  Rules,
  Decorators,
  Preprocessors,
  Assertions,
  DiffRules,
};

// FIXME: remove this once we remove `theme` from the schema
const { theme: _, ...propertiesWithoutTheme } = rootRedoclyConfigSchema.properties;
const redoclyConfigSchemaWithoutTheme = {
  ...rootRedoclyConfigSchema,
  properties: propertiesWithoutTheme,
};

export const ConfigTypes: Record<string, NodeType> = createConfigTypes(
  redoclyConfigSchemaWithoutTheme
);
export const NormalizedConfigTypes = normalizeTypes(ConfigTypes);
