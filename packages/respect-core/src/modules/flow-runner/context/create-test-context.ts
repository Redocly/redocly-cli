import {
  BaseResolver,
  detectSpec,
  getSourceDescriptionType,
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
  type SourceDescription,
} from '../../../types.js';
import { type ApiFetcher } from '../../../utils/api-fetcher.js';
import { getNestedValue } from '../../../utils/get-nested-value.js';
import { infoSubstitute } from '../../arazzo-description-generator/index.js';
import { resolveSeverityConfiguration } from '../../checks/index.js';
import { bundleOpenApi } from '../../description-parser/index.js';
import { createFaker } from '../../faker.js';
import { bundleArazzo } from '../get-test-description-from-file.js';
import { formatCliInputs } from '../inputs/index.js';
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
        if (!sourceDescription.type) {
          // set on the copy of the arazzo file, because the rest of the run reads the type too
          Object.assign(sourceDescription, {
            type: await detectSourceDescriptionType(sourceDescription, options),
          });
        }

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

async function detectSourceDescriptionType({ name, url }: SourceDescription, options: AppOptions) {
  const resolver = options.externalRefResolver ?? new BaseResolver(options.config.resolve);

  try {
    const document = await resolver.resolveDocument(options.filePath, url, true);
    if (document instanceof Error) throw document;

    const type = getSourceDescriptionType(detectSpec(document.parsed));
    if (!type) throw new Error('It is not an OpenAPI, AsyncAPI, or Arazzo description.');

    return type;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not detect the type of the source description '${name}' from '${url}': ${reason}`
    );
  }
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

  const items = 'items' in schema ? schema.items : undefined;
  if (isPlainObject(items) && Array.isArray(inputValue)) {
    inputValue.forEach((_, index) => {
      collectSecretValues(ctx, items, inputs, [...path, String(index)]);
    });
  }

  // Composition keeps the path, so only the schemas already visited there end a cycle through it.
  for (const keyword of ['allOf', 'anyOf', 'oneOf'] as const) {
    const subschemas = schema[keyword];
    if (!Array.isArray(subschemas)) continue;
    for (const subschema of subschemas) {
      collectSecretValues(ctx, subschema, inputs, path, visitedSchemas);
    }
  }
}
