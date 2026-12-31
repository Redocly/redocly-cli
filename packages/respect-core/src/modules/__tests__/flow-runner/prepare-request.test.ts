import type { TestContext, Step } from '../../../types.js';
import { ApiFetcher } from '../../../utils/api-fetcher.js';
import { prepareRequest } from '../../flow-runner/index.js';

describe('prepareRequest', () => {
  const apiClient = new ApiFetcher({});
  const ctx = {
    $env: {
      REDOCLY_DOMAIN: 'redocly.com',
    },
    $faker: {
      address: {},
      date: {},
      number: {},
      string: {},
    },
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
                  schema: {
                    type: 'integer',
                    format: 'int64',
                  },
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
                  schema: {
                    type: 'integer',
                    format: 'int64',
                  },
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
                '404': {
                  description: 'Fact not found',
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
                  schema: {
                    type: 'integer',
                    format: 'int64',
                  },
                },
                {
                  name: 'limit',
                  in: 'query',
                  description: 'limit the amount of results returned',
                  required: false,
                  schema: {
                    type: 'integer',
                    format: 'int64',
                  },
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
        },
        servers: [
          {
            url: 'https://catfact.ninja/',
          },
        ],
        info: {
          title: 'Cat Facts API',
          version: '1.0',
        },
      },
    },
    workflows: [
      {
        workflowId: 'get-breeds-workflow',
        steps: [
          {
            stepId: 'get-breeds-step',
            operationId: 'cats.getBreeds',
            checks: [],
            response: {
              body: {
                current_page: 1,
                data: [
                  {
                    breed: 'Abyssinian',
                    country: 'Ethiopia',
                    origin: 'Natural/Standard',
                    coat: 'Short',
                    pattern: 'Ticked',
                  },
                  {
                    breed: 'Aegean',
                    country: 'Greece',
                    origin: 'Natural/Standard',
                    coat: 'Semi-long',
                    pattern: 'Bi- or tri-colored',
                  },
                ],
                first_page_url: 'https://catfact.ninja/breeds?page=1',
                from: 1,
                last_page: 4,
                last_page_url: 'https://catfact.ninja/breeds?page=4',
                links: [
                  {
                    url: null,
                    label: 'Previous',
                    active: false,
                  },
                  {
                    url: 'https://catfact.ninja/breeds?page=1',
                    label: '1',
                    active: true,
                  },
                ],
                next_page_url: 'https://catfact.ninja/breeds?page=2',
                path: 'https://catfact.ninja/breeds',
                per_page: 25,
                prev_page_url: null,
                to: 25,
                total: 98,
              },
              code: 200,
              headers: {},
              contentType: 'application/json',
            },
            verboseLog: {},
          },
        ],
      },
    ],
    $workflows: {
      'get-breeds-workflow': {
        steps: {
          'get-breeds-step': {
            request: {
              headers: {},
              path: '/breeds',
              url: 'https://catfact.ninja/',
              method: 'get',
              queryParams: {},
              pathParams: {},
              headerParams: {},
            },
          },
        },
      },
    },
    $steps: {
      'get-breeds-step': {
        request: {
          headers: {},
          path: '/breeds',
          url: 'https://catfact.ninja/',
          method: 'get',
          queryParams: {},
          pathParams: {},
          headerParams: {},
        },
      },
    },
    options: {
      filePath: 'simple.yaml',
      metadata: {
        _: [],
        files: ['simple.yaml'],
        $0: 'respect',
        file: 'simple.yaml',
      },
    },
    'x-serverUrl': '',
    info: {
      title: 'Cat Facts API',
      version: '1.0',
    },
    arazzo: '1.0.1',
    sourceDescriptions: [
      {
        name: 'cats',
        type: 'openapi',
        url: 'api-samples/cats.yaml',
      },
    ],
    $outputs: {},
    apiClient,
  } as unknown as TestContext;
  const workflowName = 'get-breeds-workflow';
  const step = ctx.workflows[0].steps[0];

  it('should set apiClient step params', async () => {
    const { path, method, parameters, requestBody, openapiOperation, serverUrl } =
      await prepareRequest(ctx, step, workflowName);

    expect(path).toEqual('/breeds');
    expect(method).toEqual('get');
    expect(parameters).toEqual([
      {
        value: 'application/json',
        in: 'header',
        name: 'accept',
      },
    ]);
    expect(openapiOperation).toEqual({
      description: 'Returns a a list of breeds',
      descriptionName: 'cats',
      method: 'get',
      operationId: 'getBreeds',
      parameters: [
        {
          description: 'limit the amount of results returned',
          in: 'query',
          name: 'limit',
          required: false,
          schema: {
            format: 'int64',
            type: 'integer',
          },
        },
      ],
      path: '/breeds',
      pathParameters: [],
      responses: {
        '200': {
          content: {
            'application/json': {
              schema: {
                items: {
                  description: 'Breed',
                  properties: {
                    breed: {
                      description: 'Breed',
                      format: 'string',
                      title: 'Breed',
                      type: 'string',
                    },
                    coat: {
                      description: 'Coat',
                      format: 'string',
                      title: 'Coat',
                      type: 'string',
                    },
                    country: {
                      description: 'Country',
                      format: 'string',
                      title: 'Country',
                      type: 'string',
                    },
                    origin: {
                      description: 'Origin',
                      format: 'string',
                      title: 'Origin',
                      type: 'string',
                    },
                    pattern: {
                      description: 'Pattern',
                      format: 'string',
                      title: 'Pattern',
                      type: 'string',
                    },
                  },
                  title: 'Breed model',
                  type: 'object',
                },
                type: 'array',
              },
            },
          },
          description: 'successful operation',
        },
      },
      servers: [{ url: 'https://catfact.ninja/' }],
      summary: 'Get a list of breeds',
      tags: ['Breeds'],
    });
    expect(serverUrl).toEqual({ url: 'https://catfact.ninja/', parameters: [] });
    expect(requestBody).toEqual(undefined);
  });

  it('should pass x-allowReserved on query params when OpenAPI operation has allowReserved', async () => {
    const allowReservedCtx = {
      ...ctx,
      $sourceDescriptions: {
        cats: {
          paths: {
            '/search': {
              get: {
                operationId: 'searchAllowReserved',
                summary: 'Search',
                parameters: [
                  {
                    name: 'filter',
                    in: 'query',
                    required: true,
                    allowReserved: true,
                    schema: { type: 'string' },
                  },
                ],
                responses: { '200': { description: 'ok' } },
              },
            },
          },
          servers: [{ url: 'https://api.example.com/' }],
        },
      },
      workflows: [
        {
          workflowId: 'search-workflow',
          steps: [
            {
              stepId: 'search-step',
              operationId: 'cats.searchAllowReserved',
              checks: [],
              response: {},
            },
          ],
        },
      ],
      $workflows: {
        'search-workflow': {
          steps: {
            'search-step': { request: {} },
          },
        },
      },
      $steps: {
        'search-step': { request: {} },
      },
    } as unknown as TestContext;
    const searchStep = allowReservedCtx.workflows[0].steps[0];
    const { parameters } = await prepareRequest(allowReservedCtx, searchStep, 'search-workflow');
    const filterParam = parameters.find((p) => p.name === 'filter');
    expect(filterParam).toBeDefined();
    expect(filterParam?.allowReserved).toBe(true);
  });

  it('should set apiClient step params when descriptionOperation not provided', async () => {
    const step = {
      stepId: 'get-breeds-step',
      'x-operation': {
        url: 'http://localhost:3000/breeds',
        method: 'get',
      },
      response: {},
      checks: [],
    } as unknown as Step;

    const ctx = {
      apiClient,
      $env: {
        REDOCLY_DOMAIN: 'redocly.com',
      },
      $faker: {
        address: {},
        date: {},
        number: {},
        string: {},
      },
      $descriptions: {},
      workflows: [
        {
          workflowId: 'get-breeds-workflow',
          steps: [
            {
              stepId: 'get-breeds-step',
              'x-operation': {
                url: 'http://localhost:3000/breeds',
                method: 'get',
              },
              checks: [],
              response: {
                body: {
                  current_page: 1,
                  data: [
                    {
                      breed: 'Abyssinian',
                      country: 'Ethiopia',
                      origin: 'Natural/Standard',
                      coat: 'Short',
                      pattern: 'Ticked',
                    },
                    {
                      breed: 'Aegean',
                      country: 'Greece',
                      origin: 'Natural/Standard',
                      coat: 'Semi-long',
                      pattern: 'Bi- or tri-colored',
                    },
                  ],
                  first_page_url: 'https://catfact.ninja/breeds?page=1',
                  from: 1,
                  last_page: 4,
                  last_page_url: 'https://catfact.ninja/breeds?page=4',
                  links: [
                    {
                      url: null,
                      label: 'Previous',
                      active: false,
                    },
                    {
                      url: 'https://catfact.ninja/breeds?page=1',
                      label: '1',
                      active: true,
                    },
                  ],
                  next_page_url: 'https://catfact.ninja/breeds?page=2',
                  path: 'https://catfact.ninja/breeds',
                  per_page: 25,
                  prev_page_url: null,
                  to: 25,
                  total: 98,
                },
                code: 200,
                headers: {},
                contentType: 'application/json',
              },
              verboseLog: {},
            },
          ],
        },
      ],
      $workflows: {
        'get-breeds-workflow': {
          steps: {
            'get-breeds-step': {
              request: {
                headers: {},
                path: '/breeds',
                url: 'https://catfact.ninja/',
                method: 'get',
                queryParams: {},
                pathParams: {},
                headerParams: {},
              },
            },
          },
        },
      },
      $steps: {
        'get-breeds-step': {
          request: {
            headers: {},
            path: '/breeds',
            url: 'https://catfact.ninja/',
            method: 'get',
            queryParams: {},
            pathParams: {},
            headerParams: {},
          },
        },
      },
      options: {
        filePath: 'simple.yaml',
        metadata: {
          _: [],
          files: ['simple.yaml'],
          $0: 'respect',
          file: 'simple.yaml',
        },
      },
      'x-serverUrl': 'https://catfact.ninja/',
      info: {
        title: 'Cat Facts API',
        version: '1.0',
      },
      arazzo: '1.0.1',
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
      ],
      $outputs: {},
    } as unknown as TestContext;

    const { path, method, openapiOperation } = await prepareRequest(ctx, step, workflowName);

    expect(path).toEqual('');
    expect(method).toEqual('get');
    expect(openapiOperation).toEqual(undefined);
  });

  it('should set $steps and steps in $workflows items to ctx', async () => {
    const step = {
      stepId: 'get-breeds-step',
      'x-operation': {
        url: 'http://localhost:3000/breeds',
        method: 'get',
      },
      response: {},
      checks: [],
    } as unknown as Step;

    const ctx = {
      apiClient,
      $env: {
        REDOCLY_DOMAIN: 'redocly.com',
      },
      $faker: {
        address: {},
        date: {},
        number: {},
        string: {},
      },
      $descriptions: {},
      workflows: [
        {
          workflowId: 'get-breeds-workflow',
          steps: [
            {
              stepId: 'get-breeds-step',
              operationId: 'cats.getBreeds',
              checks: [],
              response: {
                body: {
                  current_page: 1,
                  data: [
                    {
                      breed: 'Abyssinian',
                      country: 'Ethiopia',
                      origin: 'Natural/Standard',
                      coat: 'Short',
                      pattern: 'Ticked',
                    },
                    {
                      breed: 'Aegean',
                      country: 'Greece',
                      origin: 'Natural/Standard',
                      coat: 'Semi-long',
                      pattern: 'Bi- or tri-colored',
                    },
                  ],
                  first_page_url: 'https://catfact.ninja/breeds?page=1',
                  from: 1,
                  last_page: 4,
                  last_page_url: 'https://catfact.ninja/breeds?page=4',
                  links: [
                    {
                      url: null,
                      label: 'Previous',
                      active: false,
                    },
                    {
                      url: 'https://catfact.ninja/breeds?page=1',
                      label: '1',
                      active: true,
                    },
                  ],
                  next_page_url: 'https://catfact.ninja/breeds?page=2',
                  path: 'https://catfact.ninja/breeds',
                  per_page: 25,
                  prev_page_url: null,
                  to: 25,
                  total: 98,
                },
                code: 200,
                headers: {},
                contentType: 'application/json',
              },
              verboseLog: {},
            },
          ],
        },
      ],
      $workflows: {
        'get-breeds-workflow': {
          steps: {
            'get-breeds-step': {
              request: {},
              response: {},
              outputs: {},
            },
          },
        },
      },
      $steps: {},
      options: {
        filePath: 'simple.yaml',
        metadata: {
          _: [],
          files: ['simple.yaml'],
          $0: 'respect',
          file: 'simple.yaml',
        },
      },
      info: {
        title: 'Cat Facts API',
        version: '1.0',
      },
      arazzo: '1.0.1',
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
      ],
      $outputs: {},
    } as unknown as TestContext;

    const { path, method, openapiOperation } = await prepareRequest(ctx, step, workflowName);

    expect(path).toEqual('');
    expect(method).toEqual('get');
    expect(openapiOperation).toEqual(undefined);
  });

  it('should throw an error when serverUrl not defined', async () => {
    const step = {
      stepId: 'get-breeds-step',
      operationId: 'cats.getBreeds',
      response: {},
      checks: [],
    } as unknown as Step;

    const ctx = {
      apiClient,
      $env: {
        REDOCLY_DOMAIN: 'redocly.com',
      },
      $faker: {
        address: {},
        date: {},
        number: {},
        string: {},
      },
      $descriptions: {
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
                    schema: {
                      type: 'integer',
                      format: 'int64',
                    },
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
          },
          servers: [],
          info: {
            title: 'Cat Facts API',
            version: '1.0',
          },
        },
      },
      workflows: [
        {
          workflowId: 'get-breeds-workflow',
          steps: [
            {
              stepId: 'get-breeds-step',
              operationId: 'cats.getBreeds',
              checks: [],
              response: {
                body: {
                  current_page: 1,
                  data: [
                    {
                      breed: 'Abyssinian',
                      country: 'Ethiopia',
                      origin: 'Natural/Standard',
                      coat: 'Short',
                      pattern: 'Ticked',
                    },
                    {
                      breed: 'Aegean',
                      country: 'Greece',
                      origin: 'Natural/Standard',
                      coat: 'Semi-long',
                      pattern: 'Bi- or tri-colored',
                    },
                  ],
                  first_page_url: 'https://catfact.ninja/breeds?page=1',
                  from: 1,
                  last_page: 4,
                  last_page_url: 'https://catfact.ninja/breeds?page=4',
                  links: [
                    {
                      url: null,
                      label: 'Previous',
                      active: false,
                    },
                    {
                      url: 'https://catfact.ninja/breeds?page=1',
                      label: '1',
                      active: true,
                    },
                  ],
                  next_page_url: 'https://catfact.ninja/breeds?page=2',
                  path: 'https://catfact.ninja/breeds',
                  per_page: 25,
                  prev_page_url: null,
                  to: 25,
                  total: 98,
                },
                code: 200,
                headers: {},
                contentType: 'application/json',
              },
              verboseLog: {},
            },
          ],
        },
      ],
      $workflows: {
        'get-breeds-workflow': {
          steps: {
            'get-breeds-step': {
              request: {},
              response: {},
              outputs: {},
            },
          },
        },
      },
      $steps: {},
      options: {
        filePath: 'simple.yaml',
        metadata: {
          _: [],
          files: ['simple.yaml'],
          $0: 'respect',
          file: 'simple.yaml',
        },
      },
      'x-serverUrl': '',
      info: {
        title: 'Cat Facts API',
        version: '1.0',
      },
      arazzo: '1.0.1',
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
        {
          name: 'dogs',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
      ],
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
                    schema: {
                      type: 'integer',
                      format: 'int64',
                    },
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
          },
          servers: [],
          info: {
            title: 'Cat Facts API',
            version: '1.0',
          },
        },
      },
      $outputs: {},
    } as unknown as TestContext;

    await expect(prepareRequest(ctx, step, workflowName)).rejects.toThrow(
      'No servers found in API description'
    );
  });

  it('should through an error when method missing', async () => {
    const step = {
      stepId: 'get-breeds-step',
      'x-operation': {
        url: 'https://catfact.ninja/breeds',
        method: '',
      },
      response: {},
      checks: [],
    } as unknown as Step;

    const ctx = {
      apiClient,
      $env: {
        REDOCLY_DOMAIN: 'redocly.com',
      },
      $faker: {
        address: {},
        date: {},
        number: {},
        string: {},
      },
      $descriptions: {},
      workflows: [
        {
          workflowId: 'get-breeds-workflow',
          steps: [
            {
              stepId: 'get-breeds-step',
              operationId: 'cats.getBreeds',
              checks: [],
              response: {
                body: {
                  current_page: 1,
                  data: [
                    {
                      breed: 'Abyssinian',
                      country: 'Ethiopia',
                      origin: 'Natural/Standard',
                      coat: 'Short',
                      pattern: 'Ticked',
                    },
                    {
                      breed: 'Aegean',
                      country: 'Greece',
                      origin: 'Natural/Standard',
                      coat: 'Semi-long',
                      pattern: 'Bi- or tri-colored',
                    },
                  ],
                  first_page_url: 'https://catfact.ninja/breeds?page=1',
                  from: 1,
                  last_page: 4,
                  last_page_url: 'https://catfact.ninja/breeds?page=4',
                  links: [
                    {
                      url: null,
                      label: 'Previous',
                      active: false,
                    },
                    {
                      url: 'https://catfact.ninja/breeds?page=1',
                      label: '1',
                      active: true,
                    },
                  ],
                  next_page_url: 'https://catfact.ninja/breeds?page=2',
                  path: 'https://catfact.ninja/breeds',
                  per_page: 25,
                  prev_page_url: null,
                  to: 25,
                  total: 98,
                },
                code: 200,
                headers: {},
                contentType: 'application/json',
              },
              verboseLog: {},
            },
          ],
        },
      ],
      $workflows: {
        'get-breeds-workflow': {
          steps: {},
        },
      },
      $steps: {},
      options: {
        filePath: 'simple.yaml',
        metadata: {
          _: [],
          files: ['simple.yaml'],
          $0: 'respect',
          file: 'simple.yaml',
        },
      },
      'x-serverUrl': '',
      info: {
        title: 'Cat Facts API',
        version: '1.0',
      },
      arazzo: '1.0.1',
      sourceDescriptions: [
        {
          name: 'cats',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
        {
          name: 'cats-legacy',
          type: 'openapi',
          url: 'api-samples/cats.yaml',
        },
      ],
      $outputs: {},
    } as unknown as TestContext;

    await expect(prepareRequest(ctx, step, workflowName)).rejects.toThrow(
      '"method" is required to make a request'
    );
  });

  it('should merge workflow and step level params with reference property without duplicates prefer step params', async () => {
    const localCtx = {
      ...ctx,
      ...{
        workflows: [
          {
            workflowId: 'get-breeds-workflow',
            parameters: [
              {
                reference: '$components.parameters.page',
                value: 100,
              },
            ],
            steps: [
              {
                stepId: 'get-breeds-step',
                operationId: 'cats.getBreeds',
                checks: [],
                response: {
                  body: {
                    current_page: 1,
                    data: [
                      {
                        breed: 'Abyssinian',
                        country: 'Ethiopia',
                        origin: 'Natural/Standard',
                        coat: 'Short',
                        pattern: 'Ticked',
                      },
                      {
                        breed: 'Aegean',
                        country: 'Greece',
                        origin: 'Natural/Standard',
                        coat: 'Semi-long',
                        pattern: 'Bi- or tri-colored',
                      },
                    ],
                    first_page_url: 'https://catfact.ninja/breeds?page=1',
                    from: 1,
                    last_page: 4,
                    last_page_url: 'https://catfact.ninja/breeds?page=4',
                    links: [
                      {
                        url: null,
                        label: 'Previous',
                        active: false,
                      },
                      {
                        url: 'https://catfact.ninja/breeds?page=1',
                        label: '1',
                        active: true,
                      },
                    ],
                    next_page_url: 'https://catfact.ninja/breeds?page=2',
                    path: 'https://catfact.ninja/breeds',
                    per_page: 25,
                    prev_page_url: null,
                    to: 25,
                    total: 98,
                  },
                  code: 200,
                  headers: {},
                  contentType: 'application/json',
                },
                verboseLog: {},
              },
            ],
          },
        ],
        $workflows: {
          'get-breeds-workflow': {
            parameters: [
              {
                reference: '$components.parameters.page',
                value: 100,
              },
            ],
            steps: {
              'get-breeds-step': {
                request: {
                  headers: {},
                  path: '/breeds',
                  url: 'https://catfact.ninja/',
                  method: 'get',
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                },
              },
            },
          },
        },
        $components: {
          parameters: {
            page: {
              name: 'page',
              in: 'header',
              value: 1,
            },
            pageSize: {
              name: 'pageSize',
              in: 'header',
              value: 100,
            },
          },
        },
      },
    } as unknown as TestContext;

    const step = {
      stepId: 'get-breeds-step',
      operationId: 'cats.getBreeds',
      checks: [],
      response: {
        body: {
          current_page: 1,
          data: [
            {
              breed: 'Abyssinian',
              country: 'Ethiopia',
              origin: 'Natural/Standard',
              coat: 'Short',
              pattern: 'Ticked',
            },
            {
              breed: 'Aegean',
              country: 'Greece',
              origin: 'Natural/Standard',
              coat: 'Semi-long',
              pattern: 'Bi- or tri-colored',
            },
          ],
          first_page_url: 'https://catfact.ninja/breeds?page=1',
          from: 1,
          last_page: 4,
          last_page_url: 'https://catfact.ninja/breeds?page=4',
          links: [
            {
              url: null,
              label: 'Previous',
              active: false,
            },
            {
              url: 'https://catfact.ninja/breeds?page=1',
              label: '1',
              active: true,
            },
          ],
          next_page_url: 'https://catfact.ninja/breeds?page=2',
          path: 'https://catfact.ninja/breeds',
          per_page: 25,
          prev_page_url: null,
          to: 25,
          total: 98,
        },
        code: 200,
        headers: {},
        contentType: 'application/json',
      },
      verboseLog: {},
      parameters: [
        {
          reference: '$components.parameters.page',
        },
      ],
    } as unknown as Step;

    const { path, method, parameters } = await prepareRequest(localCtx, step, workflowName);

    expect(path).toEqual('/breeds');
    expect(method).toEqual('get');
    expect(parameters).toEqual([
      {
        value: 'application/json',
        in: 'header',
        name: 'accept',
      },
      {
        value: 1,
        in: 'header',
        name: 'page',
      },
    ]);
  });

  it('should merge workflow and step level unique reference params', async () => {
    const localCtx = {
      ...ctx,
      ...{
        workflows: [
          {
            workflowId: 'get-breeds-workflow',
            parameters: [
              {
                name: 'pageSize',
                in: 'header',
                value: 100,
              },
            ],
            steps: [
              {
                stepId: 'get-breeds-step',
                operationId: 'cats.getBreeds',
                checks: [],
                response: {
                  body: {
                    current_page: 1,
                    data: [
                      {
                        breed: 'Abyssinian',
                        country: 'Ethiopia',
                        origin: 'Natural/Standard',
                        coat: 'Short',
                        pattern: 'Ticked',
                      },
                      {
                        breed: 'Aegean',
                        country: 'Greece',
                        origin: 'Natural/Standard',
                        coat: 'Semi-long',
                        pattern: 'Bi- or tri-colored',
                      },
                    ],
                    first_page_url: 'https://catfact.ninja/breeds?page=1',
                    from: 1,
                    last_page: 4,
                    last_page_url: 'https://catfact.ninja/breeds?page=4',
                    links: [
                      {
                        url: null,
                        label: 'Previous',
                        active: false,
                      },
                      {
                        url: 'https://catfact.ninja/breeds?page=1',
                        label: '1',
                        active: true,
                      },
                    ],
                    next_page_url: 'https://catfact.ninja/breeds?page=2',
                    path: 'https://catfact.ninja/breeds',
                    per_page: 25,
                    prev_page_url: null,
                    to: 25,
                    total: 98,
                  },
                  code: 200,
                  headers: {},
                  contentType: 'application/json',
                },
                verboseLog: {},
              },
            ],
          },
        ],
        $workflows: {
          'get-breeds-workflow': {
            parameters: [
              {
                name: 'pageSize',
                in: 'header',
                value: 100,
              },
            ],
            steps: {
              'get-breeds-step': {
                request: {
                  headers: {},
                  path: '/breeds',
                  url: 'https://catfact.ninja/',
                  method: 'get',
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                },
              },
            },
          },
        },
        $components: {
          parameters: {
            page: {
              name: 'page',
              in: 'header',
              value: 1,
            },
            pageSize: {
              name: 'pageSize',
              in: 'header',
              value: 100,
            },
          },
        },
      },
    } as unknown as TestContext;

    const step = {
      stepId: 'get-breeds-step',
      operationId: 'cats.getBreeds',
      checks: [],
      response: {
        body: {
          current_page: 1,
          data: [
            {
              breed: 'Abyssinian',
              country: 'Ethiopia',
              origin: 'Natural/Standard',
              coat: 'Short',
              pattern: 'Ticked',
            },
            {
              breed: 'Aegean',
              country: 'Greece',
              origin: 'Natural/Standard',
              coat: 'Semi-long',
              pattern: 'Bi- or tri-colored',
            },
          ],
          first_page_url: 'https://catfact.ninja/breeds?page=1',
          from: 1,
          last_page: 4,
          last_page_url: 'https://catfact.ninja/breeds?page=4',
          links: [
            {
              url: null,
              label: 'Previous',
              active: false,
            },
            {
              url: 'https://catfact.ninja/breeds?page=1',
              label: '1',
              active: true,
            },
          ],
          next_page_url: 'https://catfact.ninja/breeds?page=2',
          path: 'https://catfact.ninja/breeds',
          per_page: 25,
          prev_page_url: null,
          to: 25,
          total: 98,
        },
        code: 200,
        headers: {},
        contentType: 'application/json',
      },
      verboseLog: {},
      parameters: [
        {
          reference: '$components.parameters.page',
        },
      ],
    } as unknown as Step;

    const { path, method, parameters } = await prepareRequest(localCtx, step, workflowName);

    expect(path).toEqual('/breeds');
    expect(method).toEqual('get');
    expect(parameters).toEqual([
      {
        value: 'application/json',
        in: 'header',
        name: 'accept',
      },
      {
        value: 100,
        in: 'header',
        name: 'pageSize',
      },
      {
        value: 1,
        in: 'header',
        name: 'page',
      },
    ]);
  });

  it('should merge cookie parameters from workflow and step', async () => {
    const localCtx = {
      ...ctx,
      ...{
        workflows: [
          {
            workflowId: 'get-breeds-workflow',
            parameters: [
              {
                name: 'pageSize',
                in: 'header',
                value: 100,
              },
              {
                name: 'cookie',
                in: 'header',
                value: 'sessionId=32; userId=MzI=; workflow-cookie=32',
              },
              {
                name: 'token-from-workflow',
                in: 'cookie',
                value: '32',
              },
            ],
            steps: [
              {
                stepId: 'get-breeds-step',
                operationId: 'cats.getBreeds',
                parameters: [
                  {
                    name: 'step-header',
                    in: 'header',
                    value: 'step-header-value',
                  },
                  {
                    name: 'token-from-step',
                    in: 'cookie',
                    value: '42',
                  },
                  {
                    name: 'cookie',
                    in: 'header',
                    value: 'sessionId=42;stepСookie=42',
                  },
                ],
                checks: [],
                response: {
                  body: {
                    current_page: 1,
                    data: [
                      {
                        breed: 'Abyssinian',
                        country: 'Ethiopia',
                        origin: 'Natural/Standard',
                        coat: 'Short',
                        pattern: 'Ticked',
                      },
                      {
                        breed: 'Aegean',
                        country: 'Greece',
                        origin: 'Natural/Standard',
                        coat: 'Semi-long',
                        pattern: 'Bi- or tri-colored',
                      },
                    ],
                    first_page_url: 'https://catfact.ninja/breeds?page=1',
                    from: 1,
                    last_page: 4,
                    last_page_url: 'https://catfact.ninja/breeds?page=4',
                    links: [
                      {
                        url: null,
                        label: 'Previous',
                        active: false,
                      },
                      {
                        url: 'https://catfact.ninja/breeds?page=1',
                        label: '1',
                        active: true,
                      },
                    ],
                    next_page_url: 'https://catfact.ninja/breeds?page=2',
                    path: 'https://catfact.ninja/breeds',
                    per_page: 25,
                    prev_page_url: null,
                    to: 25,
                    total: 98,
                  },
                  code: 200,
                  headers: {},
                  contentType: 'application/json',
                },
                verboseLog: {},
              },
            ],
          },
        ],
        $workflows: {
          'get-breeds-workflow': {
            parameters: [
              {
                name: 'pageSize',
                in: 'header',
                value: 100,
              },
            ],
            steps: {
              'get-breeds-step': {
                request: {
                  headers: {},
                  path: '/breeds',
                  url: 'https://catfact.ninja/',
                  method: 'get',
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                },
              },
            },
          },
        },
        $components: {
          parameters: {
            page: {
              name: 'page',
              in: 'header',
              value: 1,
            },
            pageSize: {
              name: 'pageSize',
              in: 'header',
              value: 100,
            },
          },
        },
      },
    } as unknown as TestContext;

    const step = {
      stepId: 'get-breeds-step',
      operationId: 'cats.getBreeds',
      checks: [],
    } as unknown as Step;

    const { parameters } = await prepareRequest(localCtx, step, workflowName);

    expect(parameters).toEqual([
      {
        value: 'application/json',
        in: 'header',
        name: 'accept',
      },
      {
        value: 100,
        in: 'header',
        name: 'pageSize',
      },
      {
        value: '32',
        in: 'cookie',
        name: 'sessionId',
      },
      {
        value: 'MzI=',
        in: 'cookie',
        name: 'userId',
      },
      {
        value: '32',
        in: 'cookie',
        name: 'workflow-cookie',
      },
      {
        value: '32',
        in: 'cookie',
        name: 'token-from-workflow',
      },
    ]);
  });

  describe('multipart/form-data request body', () => {
    function createMultipartCtx(step: Record<string, unknown>) {
      return {
        ...ctx,
        $sourceDescriptions: {
          cats: {
            paths: {
              '/breeds': {
                post: {
                  operationId: 'createBreed',
                  requestBody: {
                    content: {
                      'multipart/form-data': {
                        schema: {
                          type: 'object',
                          properties: { breed: { type: 'string' } },
                        },
                        example: { breed: 'Maine Coon' },
                      },
                    },
                  },
                  responses: { '201': { description: 'created' } },
                },
              },
            },
            servers: [{ url: 'https://api.example.com/' }],
          },
        },
        workflows: [
          {
            workflowId: 'create-breed-workflow',
            steps: [
              {
                stepId: 'create-breed-step',
                operationId: 'cats.createBreed',
                checks: [],
                response: {},
                ...step,
              },
            ],
          },
        ],
        $workflows: {
          'create-breed-workflow': {
            steps: {
              'create-breed-step': { request: {} },
            },
          },
        },
        $steps: {
          'create-breed-step': { request: {} },
        },
      } as unknown as TestContext;
    }

    it('should send the request body of the description as a form when a multipart step has no payload', async () => {
      const multipartCtx = createMultipartCtx({
        requestBody: { contentType: 'multipart/form-data' },
      });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect([...requestBody.entries()]).toEqual([['breed', 'Maine Coon']]);
    });

    it('should send the request body of the description as a form when the step has no request body', async () => {
      const multipartCtx = createMultipartCtx({});

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect([...requestBody.entries()]).toEqual([['breed', 'Maine Coon']]);
    });

    it('should send the payload as a form when only the description sets the multipart content type', async () => {
      const multipartCtx = createMultipartCtx({
        requestBody: { payload: { breed: 'Sphynx' } },
      });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect([...requestBody.entries()]).toEqual([['breed', 'Sphynx']]);
    });

    it('should send the payload as a form when a header parameter sets the multipart content type', async () => {
      const multipartCtx = createMultipartCtx({
        operationId: undefined,
        'x-operation': { url: 'https://api.example.com/breeds', method: 'post' },
        parameters: [{ in: 'header', name: 'Content-Type', value: 'multipart/form-data' }],
        requestBody: { payload: { breed: 'Sphynx' } },
      });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect([...requestBody.entries()]).toEqual([['breed', 'Sphynx']]);
    });

    it('should not send a form when a header parameter replaces the multipart content type of the description', async () => {
      const multipartCtx = createMultipartCtx({
        parameters: [{ in: 'header', name: 'Content-Type', value: 'application/json' }],
        requestBody: { payload: { breed: 'Sphynx' } },
      });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect(requestBody).toEqual({ breed: 'Sphynx' });
    });

    it('should send no body when a multipart content type has no payload to send', async () => {
      const multipartCtx = createMultipartCtx({
        operationId: undefined,
        'x-operation': { url: 'https://api.example.com/breeds', method: 'get' },
        parameters: [{ in: 'header', name: 'Content-Type', value: 'multipart/form-data' }],
      });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect(requestBody).toBeUndefined();
    });

    it('should send a payload that is not an object as it is', async () => {
      const multipartCtx = createMultipartCtx({ requestBody: { payload: 'raw text body' } });

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect(requestBody).toEqual('raw text body');
    });

    it('should evaluate a Selector Object when a header parameter replaces the multipart content type', async () => {
      const multipartCtx = createMultipartCtx({
        parameters: [{ in: 'header', name: 'Content-Type', value: 'application/json' }],
        requestBody: {
          payload: { breed: { context: '$inputs.cat', selector: '$.breed', type: 'jsonpath' } },
        },
      });
      multipartCtx.$inputs = { cat: { breed: 'Sphynx' } };

      const { requestBody } = await prepareRequest(
        multipartCtx,
        multipartCtx.workflows[0].steps[0],
        'create-breed-workflow'
      );

      expect(requestBody).toEqual({ breed: 'Sphynx' });
    });
  });

  describe('JSON request body written as text', () => {
    function createOrderCtx(step: Record<string, unknown>) {
      return {
        ...ctx,
        $inputs: { name: 'a"b', note: '[1, 2]' },
        secretsSet: new Set<string>(),
        $sourceDescriptions: {
          cafe: {
            paths: {
              '/orders': {
                post: {
                  operationId: 'createOrder',
                  requestBody: {
                    content: {
                      'application/json': {
                        schema: {
                          type: 'object',
                          properties: {
                            customerName: { type: 'string' },
                            pickupCode: { type: 'string', format: 'password' },
                          },
                        },
                      },
                    },
                  },
                  responses: { '201': { description: 'created' } },
                },
              },
            },
            servers: [{ url: 'https://api.cafe.redocly.com/' }],
          },
        },
        workflows: [
          {
            workflowId: 'order-workflow',
            steps: [
              {
                stepId: 'create-order',
                operationId: 'cafe.createOrder',
                checks: [],
                response: {},
                ...step,
              },
            ],
          },
        ],
        $workflows: { 'order-workflow': { steps: { 'create-order': { request: {} } } } },
        $steps: { 'create-order': { request: {} } },
      } as unknown as TestContext;
    }

    function prepareOrderRequest(orderCtx: TestContext) {
      return prepareRequest(orderCtx, orderCtx.workflows[0].steps[0], 'order-workflow');
    }

    it('should send the text as it is written and keep its value in the step context', async () => {
      const orderCtx = createOrderCtx({
        requestBody: {
          contentType: 'application/json',
          payload: '{"orderId": 12345678901234567890, "customerName": "{$inputs.name}"}',
        },
      });

      const { requestBody, requestBodyText } = await prepareOrderRequest(orderCtx);

      expect(requestBodyText).toEqual('{"orderId": 12345678901234567890, "customerName": "a\\"b"}');
      expect(requestBody).toEqual({
        orderId: Number('12345678901234567890'),
        customerName: 'a"b',
      });
      expect(orderCtx.$workflows['order-workflow'].steps['create-order'].request?.body).toEqual(
        requestBody
      );
    });

    it('should escape the values when a header parameter sets the JSON content type', async () => {
      const orderCtx = createOrderCtx({
        operationId: undefined,
        'x-operation': { url: 'https://api.cafe.redocly.com/orders', method: 'post' },
        parameters: [{ in: 'header', name: 'Content-Type', value: 'application/json' }],
        requestBody: { payload: '{"customerName": "{$inputs.name}"}' },
      });

      const { requestBody } = await prepareOrderRequest(orderCtx);

      expect(requestBody).toEqual({ customerName: 'a"b' });
    });

    it('should escape the values of a JSON Lines payload and keep it as text', async () => {
      const orderCtx = createOrderCtx({
        requestBody: {
          contentType: 'application/jsonl',
          payload: '{"customerName": "{$inputs.name}"}\n{"customerName": "Mary Ann"}',
        },
      });

      const { requestBody, requestBodyText } = await prepareOrderRequest(orderCtx);

      expect(requestBody).toEqual('{"customerName": "a\\"b"}\n{"customerName": "Mary Ann"}');
      expect(requestBodyText).toBeUndefined();
    });

    it('should not escape the values of text that is not a JSON object or array', async () => {
      const orderCtx = createOrderCtx({
        requestBody: {
          contentType: 'application/json',
          payload: 'The guest said "{$inputs.name}"',
        },
      });

      const { requestBody, requestBodyText } = await prepareOrderRequest(orderCtx);

      expect(requestBody).toEqual('The guest said "a"b"');
      expect(requestBodyText).toBeUndefined();
    });

    it('should keep the type of a string value that holds JSON', async () => {
      const orderCtx = createOrderCtx({
        requestBody: { contentType: 'application/json', payload: '$inputs.note' },
      });

      const { requestBody, requestBodyText } = await prepareOrderRequest(orderCtx);

      expect(requestBody).toEqual('[1, 2]');
      expect(requestBodyText).toBeUndefined();
    });

    it('should send the value with the replacements and not the text', async () => {
      const orderCtx = createOrderCtx({
        requestBody: {
          contentType: 'application/json',
          payload: '{"customerName": "Mary Ann"}',
          replacements: [{ target: '/customerName', value: '{$inputs.name}' }],
        },
      });

      const { requestBody, requestBodyText } = await prepareOrderRequest(orderCtx);

      expect(requestBody).toEqual({ customerName: 'a"b' });
      expect(requestBodyText).toBeUndefined();
    });

    it('should collect the password values', async () => {
      const orderCtx = createOrderCtx({
        requestBody: {
          contentType: 'application/json',
          payload: '{"customerName": "Mary Ann", "pickupCode": "cafe-pickup-1234"}',
        },
      });

      await prepareOrderRequest(orderCtx);

      expect([...orderCtx.secretsSet]).toEqual(['cafe-pickup-1234']);
    });
  });

  it('should handle null request body', async () => {
    const workflowName = 'create-item-workflow';
    const step = {
      stepId: 'create-item-step',
      'x-operation': {
        url: 'http://localhost:3000/items',
        method: 'post',
      },
      requestBody: {
        payload: null,
      },
      checks: [],
    } as unknown as Step;

    const localCtx = {
      apiClient,
      $env: {},
      $faker: {},
      $descriptions: {},
      workflows: [
        {
          workflowId: 'create-item-workflow',
          steps: [step],
        },
      ],
      $workflows: {
        'create-item-workflow': {
          steps: {},
        },
      },
      $steps: {},
      options: {
        filePath: 'test.yaml',
        metadata: {},
      },
      'x-serverUrl': '',
      $outputs: {},
    } as unknown as TestContext;

    const { requestBody } = await prepareRequest(localCtx, step, workflowName);

    expect(requestBody).toBeNull();
  });

  it('should resolve a relative OAuth2 tokenUrl against the server URL with its variables', async () => {
    const workflowName = 'list-orders-workflow';
    const step = {
      stepId: 'list-orders',
      operationId: 'listOrders',
      'x-security': [
        {
          schemeName: 'OAuth2',
          values: { clientId: 'cafe-client', clientSecret: 'secret' },
        },
      ],
      checks: [],
    } as unknown as Step;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify({ access_token: 'new-token' }))
    );

    const localCtx = {
      apiClient,
      $sourceDescriptions: {
        'cafe-api': {
          servers: [
            {
              url: 'https://{region}.cafe.redocly.com/v1',
              variables: { region: { default: 'api' } },
            },
          ],
          paths: {
            '/orders': { get: { operationId: 'listOrders', responses: {} } },
          },
          components: {
            securitySchemes: {
              OAuth2: {
                type: 'oauth2',
                flows: { clientCredentials: { tokenUrl: '/oauth2/token', scopes: {} } },
              },
            },
          },
        },
      },
      sourceDescriptions: [{ name: 'cafe-api', type: 'openapi', url: 'cafe.yaml' }],
      workflows: [{ workflowId: workflowName, steps: [step] }],
      $workflows: { [workflowName]: { steps: {} } },
      $steps: {},
      $outputs: {},
      options: { filePath: 'test.yaml', fetch: fetchMock, maxFetchTimeout: 1000 },
      secretsSet: new Set<string>(),
      oauth2TokenCache: new Map(),
    } as unknown as TestContext;

    const { parameters } = await prepareRequest(localCtx, step, workflowName);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.cafe.redocly.com/oauth2/token',
      expect.anything()
    );
    expect(parameters).toContainEqual({
      in: 'header',
      name: 'Authorization',
      value: 'Bearer new-token',
    });
  });

  it('should drop the Authorization header when digest is the last x-security entry', async () => {
    const workflowName = 'list-orders-workflow';
    const step = {
      stepId: 'list-orders',
      operationId: 'listOrders',
      parameters: [{ in: 'header', name: 'authorization', value: 'overridden-step-parameter' }],
      'x-security': [
        {
          scheme: { type: 'apiKey', in: 'header', name: 'Authorization' },
          values: { apiKey: 'overridden-api-key' },
        },
        {
          scheme: { type: 'http', scheme: 'digest' },
          values: { username: 'user', password: 'secret' },
        },
      ],
      checks: [],
    } as unknown as Step;

    const localCtx = {
      apiClient,
      $sourceDescriptions: {
        'cafe-api': {
          servers: [{ url: 'https://api.cafe.redocly.com' }],
          paths: {
            '/orders': { get: { operationId: 'listOrders', responses: {} } },
          },
        },
      },
      sourceDescriptions: [{ name: 'cafe-api', type: 'openapi', url: 'cafe.yaml' }],
      workflows: [{ workflowId: workflowName, steps: [step] }],
      $workflows: { [workflowName]: { steps: {} } },
      $steps: {},
      $outputs: {},
      options: { filePath: 'test.yaml' },
      secretsSet: new Set<string>(),
    } as unknown as TestContext;

    const { parameters, digestCredentials } = await prepareRequest(localCtx, step, workflowName);

    expect(digestCredentials).toEqual({ username: 'user', password: 'secret' });
    expect(parameters).toEqual([]);
    expect(localCtx.$workflows[workflowName].steps['list-orders'].request?.header).toEqual({});
  });
});
