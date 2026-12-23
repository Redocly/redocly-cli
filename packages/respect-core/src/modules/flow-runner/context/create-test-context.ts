import {
  BaseResolver,
  isPlainObject,
  isRef,
  type Oas3Schema,
  type Oas3_1Schema,
  type Referenced,
} from '@redocly/openapi-core';

import {
  type TestDescription,
  type AppOptions,
  type TestContext,
  type InputSchema,
} from '../../../types.js';
import { type ApiFetcher } from '../../../utils/api-fetcher.js';
import { getNestedValue } from '../../../utils/get-nested-value.js';
import { infoSubstitute } from '../../arazzo-description-generator/index.js';
import { resolveSeverityConfiguration } from '../../checks/index.js';
import { bundleOpenApi } from '../../description-parser/index.js';
import { createFaker } from '../../faker.js';
import { bundleArazzo } from '../get-test-description-from-file.js';
import { formatCliInputs, getInPlaceSubschemas } from '../inputs/index.js';
import { getPublicWorkflows } from './set-public-workflows.js';

const faker = createFaker();

interface Descriptions {
  [key: string]: any;
}

export async function createTestContext(
  testDescription: TestDescription,
  options: AppOptions,
  apiClient: ApiFetcher,
  secretsSet = new Set<string>(),
  oauth2TokenCache: TestContext['oauth2TokenCache'] = new Map()
): Promise<TestContext> {
  const sourceDescriptions = testDescription?.sourceDescriptions;

  const bundledDescriptions = {} as Descriptions;

  if (sourceDescriptions) {
    await Promise.all(
      sourceDescriptions.map(async (sourceDescription) => {
        if (sourceDescription.type === 'openapi') {
          const parsedDocument = await bundleOpenApi({
            descriptionPath: sourceDescription.url,
            config: options.config,
            base: options.filePath,
            externalRefResolver: options?.externalRefResolver,
          });
          const { openapi, paths, servers, info, security, components } = parsedDocument;
          bundledDescriptions[sourceDescription.name] = {
            openapi,
            paths,
            servers,
            info,
            security,
            components,
          };
        } else if (sourceDescription.type === 'arazzo') {
          const { url: sourceDescriptionPath, name } = sourceDescription;
          const filePath = (options.externalRefResolver ?? new BaseResolver()).resolveExternalRef(
            options.filePath,
            sourceDescriptionPath
          );
          const bundledTestDescription = await bundleArazzo({
            filePath,
            base: options.filePath,
            version: options?.version,
            logger: options.logger,
            externalRefResolver: options?.externalRefResolver,
            skipLint: options?.skipLint,
          });

          bundledDescriptions[name] = bundledTestDescription;
        }
      })
    );
  }

  for (const workflow of testDescription.workflows || []) {
    for (const step of workflow.steps) {
      step.checks = []; // we are mutating the copy of the arazzo file
    }
  }

  const ctx: TestContext = {
    $response: undefined,
    $request: undefined,
    $inputs: { env: {} },
    $faker: faker,
    $sourceDescriptions: bundledDescriptions,
    $workflows: getPublicWorkflows({
      workflows: testDescription.workflows || [],
      inputs: formatCliInputs(options?.input),
      env: options.envVariables || {},
    }),
    $steps: {},
    $components: testDescription.components || {},
    $outputs: {},

    executedSteps: [],

    workflows: testDescription.workflows || [],
    options,
    testDescription,
    info: testDescription.info || infoSubstitute,
    arazzo: testDescription.arazzo || '',
    sourceDescriptions: testDescription.sourceDescriptions || [],
    noSecretsMasking: options.noSecretsMasking || false,
    secretsSet,
    oauth2TokenCache,
    severity: resolveSeverityConfiguration(options.severity),
    apiClient,
  };

  // Collect all secret fields from the input schema and the workflow inputs
  for (const workflow of testDescription.workflows || []) {
    if (workflow.inputs) {
      collectSecretValues(ctx, workflow.inputs, ctx.$workflows[workflow.workflowId].inputs);
    }
  }

  return ctx;
}

export function collectSecretValues(
  ctx: TestContext,
  schema: InputSchema | Referenced<Oas3Schema | Oas3_1Schema> | undefined,
  inputs: Record<string, any> | undefined,
  path: string[] = [],
  visitedSchemas = new Set<object>()
) {
  if (!isPlainObject(schema) || isRef(schema) || !inputs || visitedSchemas.has(schema)) return;
  visitedSchemas.add(schema);

  const inputValue = getNestedValue(inputs, path);

  // A recursive schema has no end, so the search stops where the values end.
  if (inputValue === undefined) return;

  if (schema.format === 'password' && inputValue) {
    // A repeated form field holds its values in an array.
    for (const value of Array.isArray(inputValue) ? inputValue : [inputValue]) {
      ctx.secretsSet.add(String(value));
    }
  }

  if (schema.properties) {
    Object.entries(schema.properties).forEach(([key, value]: [string, any]) => {
      const currentPath = [...path, key];
      collectSecretValues(ctx, value, inputs, currentPath);
    });
  }

  const additionalProperties =
    'additionalProperties' in schema ? schema.additionalProperties : undefined;
  if (isPlainObject(additionalProperties) && isPlainObject(inputValue)) {
    for (const key of Object.keys(inputValue)) {
      if (Object.hasOwn(schema.properties ?? {}, key)) continue;
      collectSecretValues(ctx, additionalProperties, inputs, [...path, key]);
    }
  }

  const items = 'items' in schema ? schema.items : undefined;
  if (isPlainObject(items) && Array.isArray(inputValue)) {
    inputValue.forEach((_, index) => {
      collectSecretValues(ctx, items, inputs, [...path, String(index)]);
    });
  }

  // Composition keeps the path, so only the schemas already visited there end a cycle through it.
  for (const subschema of getInPlaceSubschemas(schema)) {
    collectSecretValues(ctx, subschema, inputs, path, visitedSchemas);
  }
}
