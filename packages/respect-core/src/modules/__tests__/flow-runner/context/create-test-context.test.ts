import { BaseResolver, createConfig, logger, type Oas3_1Schema } from '@redocly/openapi-core';

import {
  createTestContext,
  DEFAULT_SEVERITY_CONFIGURATION,
  collectSecretValues,
} from '../../../../modules/flow-runner/index.js';
import type { TestDescription, AppOptions, TestContext, Step } from '../../../../types.js';
import { ApiFetcher } from '../../../../utils/api-fetcher.js';

describe('createTestContext', () => {
  it('should create context', async () => {
    const testDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: '../../tests/e2e/respect/cat-fact-api/cats.yaml',
        },
        {
          name: 'catsTwo',
          type: 'openapi',
          url: '../../tests/e2e/respect/cat-fact-api/cats.yaml',
        },
        {
          name: 'externalWorkflow',
          type: 'arazzo',
          url: '../../tests/e2e/respect/cat-fact-api/auto-cat.arazzo.yaml',
        },
      ],
      workflows: [
        {
          workflowId: 'test',
          inputs: {
            type: 'object',
            properties: {
              env: {
                type: 'object',
                properties: {
                  AUTH_TOKEN: { type: 'string' },
                },
              },
            },
          },
          steps: [
            {
              stepId: 'test',
              operationId: 'getCat',
              successCriteria: [{ condition: '$statusCode == 200' }],
            },
          ],
        },
      ],
    } as unknown as TestDescription;

    const options = {
      filePath: 'modules/description-parser/test.test.yaml',
      workflow: undefined,
      metadata: {},
      verbose: false,
      maxSteps: 2000,
      maxFetchTimeout: 40_000,
      executionTimeout: 3_600_000,
      config: await createConfig({}),
      requestFileLoader: {
        getFileBody: async (filePath: string) => {
          return new Blob([filePath]);
        },
      },
      envVariables: {
        AUTH_TOKEN: '1234567890',
      },
      logger,
      fetch,
    } as AppOptions;

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context).toMatchObject({
      $components: {},
      $faker: expect.any(Object),
      executedSteps: [],
      $sourceDescriptions: {
        cats: {
          paths: {
            '/breeds': {
              get: {
                tags: ['Breeds'],
                summary: 'Get a list of breeds',
                description: 'Returns a a list of breeds',
                operationId: 'getBreeds',
                parameters: [
                  {
                    name: 'limit',
                    in: 'query',
                    description: 'limit the amount of results returned',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'array',
                          items: {
                            title: 'Breed model',
                            description: 'Breed',
                            properties: {
                              breed: {
                                title: 'Breed',
                                description: 'Breed',
                                type: 'string',
                                format: 'string',
                              },
                              country: {
                                title: 'Country',
                                description: 'Country',
                                type: 'string',
                                format: 'string',
                              },
                              origin: {
                                title: 'Origin',
                                description: 'Origin',
                                type: 'string',
                                format: 'string',
                              },
                              coat: {
                                title: 'Coat',
                                description: 'Coat',
                                type: 'string',
                                format: 'string',
                              },
                              pattern: {
                                title: 'Pattern',
                                description: 'Pattern',
                                type: 'string',
                                format: 'string',
                              },
                            },
                            type: 'object',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            '/facts': {
              get: {
                tags: ['Facts'],
                summary: 'Get a list of facts',
                description: 'Returns a a list of facts',
                operationId: 'getFacts',
                parameters: [
                  {
                    name: 'max_length',
                    in: 'query',
                    description: 'maximum length of returned fact',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                  {
                    name: 'limit',
                    in: 'query',
                    description: 'limit the amount of results returned',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'array',
                          items: {
                            title: 'CatFact model',
                            description: 'CatFact',
                            properties: {
                              fact: {
                                title: 'Fact',
                                description: 'Fact',
                                type: 'string',
                                format: 'string',
                              },
                              length: {
                                title: 'Length',
                                description: 'Length',
                                type: 'integer',
                                format: 'int32',
                              },
                            },
                            type: 'object',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            '/fact': {
              get: {
                tags: ['Facts'],
                summary: 'Get Random Fact',
                description: 'Returns a random fact',
                operationId: 'getRandomFact',
                parameters: [
                  {
                    name: 'max_length',
                    in: 'query',
                    description: 'maximum length of returned fact',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          title: 'CatFact model',
                          description: 'CatFact',
                          properties: {
                            fact: {
                              title: 'Fact',
                              description: 'Fact',
                              type: 'string',
                              format: 'string',
                            },
                            length: {
                              title: 'Length',
                              description: 'Length',
                              type: 'integer',
                              format: 'int32',
                            },
                          },
                          type: 'object',
                        },
                      },
                    },
                  },
                  '404': { description: 'Fact not found' },
                },
              },
            },
          },
          servers: [
            {
              url: 'https://catfact.ninja/',
            },
          ],
          info: { title: 'Cat Facts API', version: '1.0' },
        },
        catsTwo: {
          paths: {
            '/breeds': {
              get: {
                tags: ['Breeds'],
                summary: 'Get a list of breeds',
                description: 'Returns a a list of breeds',
                operationId: 'getBreeds',
                parameters: [
                  {
                    name: 'limit',
                    in: 'query',
                    description: 'limit the amount of results returned',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'array',
                          items: {
                            title: 'Breed model',
                            description: 'Breed',
                            properties: {
                              breed: {
                                title: 'Breed',
                                description: 'Breed',
                                type: 'string',
                                format: 'string',
                              },
                              country: {
                                title: 'Country',
                                description: 'Country',
                                type: 'string',
                                format: 'string',
                              },
                              origin: {
                                title: 'Origin',
                                description: 'Origin',
                                type: 'string',
                                format: 'string',
                              },
                              coat: {
                                title: 'Coat',
                                description: 'Coat',
                                type: 'string',
                                format: 'string',
                              },
                              pattern: {
                                title: 'Pattern',
                                description: 'Pattern',
                                type: 'string',
                                format: 'string',
                              },
                            },
                            type: 'object',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            '/facts': {
              get: {
                tags: ['Facts'],
                summary: 'Get a list of facts',
                description: 'Returns a a list of facts',
                operationId: 'getFacts',
                parameters: [
                  {
                    name: 'max_length',
                    in: 'query',
                    description: 'maximum length of returned fact',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                  {
                    name: 'limit',
                    in: 'query',
                    description: 'limit the amount of results returned',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'array',
                          items: {
                            title: 'CatFact model',
                            description: 'CatFact',
                            properties: {
                              fact: {
                                title: 'Fact',
                                description: 'Fact',
                                type: 'string',
                                format: 'string',
                              },
                              length: {
                                title: 'Length',
                                description: 'Length',
                                type: 'integer',
                                format: 'int32',
                              },
                            },
                            type: 'object',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            '/fact': {
              get: {
                tags: ['Facts'],
                summary: 'Get Random Fact',
                description: 'Returns a random fact',
                operationId: 'getRandomFact',
                parameters: [
                  {
                    name: 'max_length',
                    in: 'query',
                    description: 'maximum length of returned fact',
                    required: false,
                    schema: { type: 'integer', format: 'int64' },
                  },
                ],
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'application/json': {
                        schema: {
                          title: 'CatFact model',
                          description: 'CatFact',
                          properties: {
                            fact: {
                              title: 'Fact',
                              description: 'Fact',
                              type: 'string',
                              format: 'string',
                            },
                            length: {
                              title: 'Length',
                              description: 'Length',
                              type: 'integer',
                              format: 'int32',
                            },
                          },
                          type: 'object',
                        },
                      },
                    },
                  },
                  '404': { description: 'Fact not found' },
                },
              },
            },
          },
          servers: [
            {
              url: 'https://catfact.ninja/',
            },
          ],
          info: { title: 'Cat Facts API', version: '1.0' },
        },
        externalWorkflow: {
          info: {
            title: 'Cat Facts API',
            version: '1.0',
          },
          sourceDescriptions: [
            {
              name: 'cats',
              type: 'openapi',
              url: 'cats.yaml',
            },
          ],
          workflows: [
            {
              steps: [
                {
                  operationId: '$sourceDescriptions.cats.getBreeds',
                  stepId: 'get-breeds-step',
                },
              ],
              workflowId: 'get-breeds-workflow',
            },
            {
              steps: [
                {
                  operationId: '$sourceDescriptions.cats.getRandomFact',
                  stepId: 'get-fact-step',
                },
              ],
              workflowId: 'get-fact-workflow',
            },
            {
              steps: [
                {
                  operationId: '$sourceDescriptions.cats.getFacts',
                  stepId: 'get-facts-step',
                },
              ],
              workflowId: 'get-facts-workflow',
            },
          ],
          arazzo: '1.0.1',
        },
      },
      workflows: [
        {
          workflowId: 'test',
          inputs: {
            type: 'object',
            properties: {
              env: {
                type: 'object',
                properties: {
                  AUTH_TOKEN: { type: 'string' },
                },
              },
            },
          },
          steps: [
            {
              stepId: 'test',
              operationId: 'getCat',
              successCriteria: [{ condition: '$statusCode == 200' }],
              checks: [],
            },
          ],
        },
      ],
      $steps: {},
      $outputs: {},
      $workflows: {
        test: {
          inputs: {
            env: {
              AUTH_TOKEN: '1234567890',
            },
          },
          outputs: undefined,
          steps: {
            test: {},
          },
        },
      },
      $inputs: {
        env: {},
      },
      options: {
        filePath: 'modules/description-parser/test.test.yaml',
        workflow: undefined,
        metadata: {},
        verbose: false,
      },
      info: { title: 'API', version: '1.0' },
      arazzo: '1.0.1',
      secretsSet: {},
      severity: DEFAULT_SEVERITY_CONFIGURATION,
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: '../../tests/e2e/respect/cat-fact-api/cats.yaml',
        },
        {
          name: 'catsTwo',
          type: 'openapi',
          url: '../../tests/e2e/respect/cat-fact-api/cats.yaml',
        },
        {
          name: 'externalWorkflow',
          type: 'arazzo',
          url: '../../tests/e2e/respect/cat-fact-api/auto-cat.arazzo.yaml',
        },
      ],
      apiClient: expect.any(ApiFetcher),
    });
  });

  it('should clean environment variables', async () => {
    const testDescription: TestDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'test',
          steps: [{ stepId: 'test', operationId: 'getCat' } as unknown as Step],
        },
      ],
    };

    const options: AppOptions = {
      filePath: 'test.test.yaml',
      workflow: undefined,
      metadata: {},
      verbose: false,
      maxSteps: 2000,
      maxFetchTimeout: 40_000,
      config: await createConfig({}),
      requestFileLoader: {
        getFileBody: async (filePath: string) => {
          return new Blob([filePath]);
        },
      },
      envVariables: {
        TEST_VAR: 'test value',
        ANOTHER_VAR: 'another value',
      },
      logger,
      fetch,
    };

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context.$workflows.test.inputs).toEqual(undefined);
  }, 8000);

  it('should handle workflows with inputs and env variables', async () => {
    const testDescription: TestDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'test',
          inputs: {
            type: 'object',
            properties: {
              testInput: { type: 'string' },
            },
          },
          steps: [
            {
              stepId: 'test',
              operationId: 'getCat',
            } as unknown as Step,
          ],
        },
      ],
    };

    const options: AppOptions = {
      filePath: 'test.test.yaml',
      input: JSON.stringify({ testInput: 'testValue' }),
      workflow: undefined,
      skip: undefined,
      metadata: {},
      verbose: false,
      maxSteps: 2000,
      maxFetchTimeout: 40_000,
      config: await createConfig({}),
      requestFileLoader: {
        getFileBody: async (filePath: string) => {
          return new Blob([filePath]);
        },
      },
      logger: logger,
      fetch,
    };

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context.$workflows).toMatchObject({
      test: {
        inputs: {
          testInput: 'testValue',
        },
        outputs: undefined,
        steps: {
          test: expect.any(Object),
        },
      },
    });
  });

  it('should handle multiple workflows and set public workflows correctly', async () => {
    const testDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'workflow1',
          inputs: {
            type: 'object',
            properties: {
              input1: { type: 'string' },
            },
          },
          outputs: {
            output1: '$steps.step1.outputs.value',
          },
          steps: [
            {
              stepId: 'step1',
              operationId: 'operation1',
            },
          ],
        },
        {
          workflowId: 'workflow2',
          steps: [
            {
              stepId: 'step2',
              operationId: 'operation2',
            },
          ],
        },
      ],
    } as unknown as TestDescription;

    const options = {
      filePath: 'test.test.yaml',
      input: JSON.stringify({ input1: 'value1' }),
    } as unknown as AppOptions;

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context.$workflows).toEqual({
      workflow1: {
        inputs: {
          input1: 'value1',
        },
        outputs: undefined,
        steps: {
          step1: {},
        },
      },
      workflow2: {
        inputs: undefined,
        outputs: undefined,
        steps: {
          step2: {},
        },
      },
    });
  });

  it('should handle workflows without inputs', async () => {
    const testDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'workflow1',
          steps: [{ stepId: 'step1', operationId: 'operation1' }],
        },
      ],
    } as unknown as TestDescription;

    const options = {
      filePath: 'test.test.yaml',
    } as unknown as AppOptions;

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context.$workflows.workflow1.inputs).toEqual(undefined);
  });

  it('should handle env variables', async () => {
    const testDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'workflow1',
          inputs: {
            type: 'object',
            properties: {
              env: {
                type: 'object',
                properties: {
                  ENV_VAR: { type: 'string' },
                },
              },
            },
          },
          steps: [{ stepId: 'step1', operationId: 'operation1' }],
        },
      ],
    } as unknown as TestDescription;

    const options = {
      filePath: 'test.test.yaml',
      envVariables: {
        ENV_VAR: 'value',
      },
    } as unknown as AppOptions;

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient);

    expect(context.$workflows.workflow1?.inputs?.env?.ENV_VAR).toBe('value');
  });

  it('should collect secrets into the secrets set it is given', async () => {
    const testDescription = {
      arazzo: '1.0.1',
      info: { title: 'API', version: '1.0' },
      workflows: [
        {
          workflowId: 'workflow1',
          inputs: {
            type: 'object',
            properties: {
              clientSecret: { type: 'string', format: 'password' },
            },
          },
          steps: [{ stepId: 'step1', operationId: 'operation1' }],
        },
      ],
    } as unknown as TestDescription;

    const options = {
      filePath: 'test.test.yaml',
      input: JSON.stringify({ clientSecret: 'child-secret' }),
    } as unknown as AppOptions;
    const parentSecretsSet = new Set(['parent-secret']);

    const apiClient = new ApiFetcher({});
    const context = await createTestContext(testDescription, options, apiClient, parentSecretsSet);

    expect(context.secretsSet).toBe(parentSecretsSet);
    expect(parentSecretsSet).toEqual(new Set(['parent-secret', 'child-secret']));
  });

  it('should name the source description whose type cannot be detected', async () => {
    const testDescription: TestDescription = {
      arazzo: '1.0.1',
      info: { title: 'Cafe workflows', version: '1.0.0' },
      sourceDescriptions: [{ name: 'cafe-overlay', url: 'overlay.yaml' }],
      workflows: [],
    };
    const options: AppOptions = {
      filePath: 'https://example.com/cafe.arazzo.yaml',
      maxSteps: 2000,
      maxFetchTimeout: 40_000,
      config: await createConfig({}),
      requestFileLoader: { getFileBody: vi.fn() },
      externalRefResolver: new BaseResolver({
        http: { headers: [], customFetch: async () => new Response('overlay: 1.0.0') },
      }),
      logger,
      fetch,
    };

    await expect(createTestContext(testDescription, options, new ApiFetcher({}))).rejects.toThrow(
      "Could not detect the type of the source description 'cafe-overlay' from 'overlay.yaml': It is not an OpenAPI, AsyncAPI, or Arazzo description."
    );
  });
});

describe('storeSecretValues', () => {
  it('should store secret fields with inputs', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema = {
      type: 'object',
      properties: {
        password: { type: 'string', format: 'password' },
        nested: {
          type: 'object',
          properties: {
            password: { type: 'string', format: 'password' },
          },
        },
      },
    };

    const inputs = {
      password: 'password',
      nested: {
        password: 'nested-password',
      },
    };

    collectSecretValues(ctx, schema, inputs);

    expect(ctx.secretsSet).toEqual(new Set(['password', 'nested-password']));
  });

  it('should store secret env fields', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema = {
      type: 'object',
      properties: {
        env: {
          type: 'object',
          properties: {
            password: { type: 'string', format: 'password' },
            nested: {
              type: 'object',
              properties: {
                password: { type: 'string', format: 'password' },
              },
            },
          },
        },
      },
    };

    const inputs = {
      env: {
        password: 'password',
        nested: {
          password: 'nested-password',
        },
      },
    };

    collectSecretValues(ctx, schema, inputs);

    expect(ctx.secretsSet).toEqual(new Set(['password', 'nested-password']));
  });

  it('should store secret fields of a recursive schema', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    // A dereferenced `$ref` is a copy of its target, so the copy shares `properties` with the target.
    const properties = {
      password: { type: 'string', format: 'password' },
      nested: {},
    };
    const schema = { type: 'object', properties };
    properties.nested = { ...schema };

    const inputs = {
      password: 'password',
      nested: {
        password: 'nested-password',
      },
    };

    collectSecretValues(ctx, schema, inputs);

    expect(ctx.secretsSet).toEqual(new Set(['password', 'nested-password']));
  });

  it('should not store secret fields if not password format', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema = {
      type: 'object',
      properties: {
        password: { type: 'string' },
        nested: {
          type: 'object',
          properties: {
            password: { type: 'string' },
          },
        },
      },
    };

    const inputs = {
      password: 'password',
      nested: {
        password: 'nested-password',
      },
    };

    collectSecretValues(ctx, schema, inputs);

    expect(ctx.secretsSet).toEqual(new Set());
  });

  it('should store secret field with format password in object', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema = {
      type: 'string',
      format: 'password',
    };

    const inputs = {
      tocken: 'secret-token',
    };

    collectSecretValues(ctx, schema, inputs, ['tocken']);

    expect(ctx.secretsSet).toEqual(new Set(['secret-token']));
  });

  it.each(['allOf', 'anyOf', 'oneOf'] as const)(
    'should store secret fields under %s',
    (keyword) => {
      const ctx = {
        secretsSet: new Set<string>(),
      } as unknown as TestContext;

      const schema: Oas3_1Schema = {
        [keyword]: [
          { type: 'object', properties: { status: { type: 'string' } } },
          {
            type: 'object',
            properties: {
              user: {
                type: 'object',
                properties: { authToken: { type: 'string', format: 'password' } },
              },
            },
          },
        ],
      };

      const inputs = {
        user: {
          authToken: 'secret-token',
        },
      };

      collectSecretValues(ctx, schema, inputs);

      expect(ctx.secretsSet).toEqual(new Set(['secret-token']));
    }
  );

  it('should store secret fields under patternProperties and additionalProperties', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;
    const schema: Oas3_1Schema = {
      type: 'object',
      properties: { table: { type: 'string' } },
      patternProperties: {
        '^card': { type: 'string', format: 'password' },
        '^order': { type: 'string' },
        // not a valid pattern in JavaScript
        '(?i)^voucher': { type: 'string' },
      },
      additionalProperties: { type: 'string', format: 'password' },
    };

    collectSecretValues(ctx, schema, {
      table: 'table-7',
      cardNumber: '4242',
      orderId: 'order-1',
      voucher: 'V1',
    });

    expect(ctx.secretsSet).toEqual(new Set(['4242', 'V1']));
  });

  it('should store secret fields under a pattern that is valid only without the u flag', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;
    const schema: Oas3_1Schema = {
      type: 'object',
      patternProperties: { '^card\\-': { type: 'string', format: 'password' } },
    };

    collectSecretValues(ctx, schema, { 'card-number': '4242', table: 'table-7' });

    expect(ctx.secretsSet).toEqual(new Set(['4242']));
  });

  it('should store secret items under prefixItems', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;
    const schema: Oas3_1Schema = {
      type: 'array',
      prefixItems: [{ type: 'string' }, { type: 'string', format: 'password' }],
      items: { type: 'string' },
    };

    collectSecretValues(ctx, schema, ['table-7', '4242', 'latte']);

    expect(ctx.secretsSet).toEqual(new Set(['4242']));
  });

  it('should store secret fields under conditional schemas', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;
    const secretSchema = (name: string): Oas3_1Schema => ({
      type: 'object',
      properties: { [name]: { type: 'string', format: 'password' } },
    });
    const schema: Oas3_1Schema = {
      if: { type: 'object', properties: { payment: { const: 'card' } } },
      then: secretSchema('cardNumber'),
      else: secretSchema('voucher'),
      dependentSchemas: { cardNumber: secretSchema('pin') },
    };

    collectSecretValues(ctx, schema, {
      payment: 'card',
      cardNumber: '4242',
      voucher: 'V1',
      pin: '77',
    });

    expect(ctx.secretsSet).toEqual(new Set(['4242', 'V1', '77']));
  });

  it('should store secret fields of schemas that refer to each other through composition', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    // A dereferenced `$ref` is the target itself, so `Animal` and `Dog` hold each other.
    const animal: Oas3_1Schema = { type: 'object', properties: { kind: { type: 'string' } } };
    const dog: Oas3_1Schema = {
      allOf: [
        animal,
        { type: 'object', properties: { apiKey: { type: 'string', format: 'password' } } },
      ],
    };
    animal.oneOf = [dog];

    collectSecretValues(ctx, animal, { kind: 'dog', apiKey: 'secret-key' });

    expect(ctx.secretsSet).toEqual(new Set(['secret-key']));
  });

  it('should skip a composition keyword that is not a list', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema = { allOf: { type: 'object' } } as unknown as Oas3_1Schema;

    expect(() => collectSecretValues(ctx, schema, { name: 'x' })).not.toThrow();
  });

  it('should store secret fields inside array items', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema: Oas3_1Schema = {
      type: 'object',
      properties: {
        recoveryCodes: { type: 'array', items: { type: 'string', format: 'password' } },
        sessions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              token: { type: 'string', format: 'password' },
            },
          },
        },
      },
    };

    const inputs = {
      recoveryCodes: ['code-1', 'code-2'],
      sessions: [
        { name: 'desktop', token: 'token-1' },
        { name: 'phone', token: 'token-2' },
      ],
    };

    collectSecretValues(ctx, schema, inputs);

    expect(ctx.secretsSet).toEqual(new Set(['code-1', 'code-2', 'token-1', 'token-2']));
  });

  it('should collect each value of a repeated password field', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema: Oas3_1Schema = {
      type: 'object',
      properties: {
        password: { type: 'string', format: 'password' },
      },
    };

    collectSecretValues(ctx, schema, { password: ['firstSecret1', 'secondSecret2'] });

    expect(ctx.secretsSet).toEqual(new Set(['firstSecret1', 'secondSecret2']));
  });

  it('should skip a boolean subschema', () => {
    const ctx = {
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const schema: Oas3_1Schema = {
      type: 'object',
      properties: {
        status: true as unknown as Oas3_1Schema,
        token: { type: 'string', format: 'password' },
      },
    };

    collectSecretValues(ctx, schema, { status: 'active', token: 'secret-token' });

    expect(ctx.secretsSet).toEqual(new Set(['secret-token']));
  });
});
