import { red } from 'colorette';

import type { TestContext } from '../../../types.js';
import { ApiFetcher } from '../../../utils/api-fetcher.js';
import {
  getOperationFromDescriptionBySource,
  getOperationFromDescription,
  type DescriptionSource,
} from '../../description-parser/index.js';

describe('getOperationFromDescriptionBySource', () => {
  const apiClient = new ApiFetcher({});
  const context = {
    apiClient,
    $sourceDescriptions: {
      cats: {
        paths: {
          '/pet': {
            get: {
              operationId: 'getPet',
            },
            post: {
              operationId: 'postPet',
            },
          },
          '/pet/{petId}': {
            get: {
              operationId: 'getPetById',
            },
            delete: {
              operationId: 'deletePetById',
            },
          },
        },
      },
    },
    sourceDescriptions: [
      {
        name: 'cats',
        type: 'openapi',
        url: 'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml',
      },
    ],
  } as unknown as TestContext;

  describe('when operationPath is provided', () => {
    it('should return the operation if it exists', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationPath:
            'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml#/paths/~1pet/get',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPet',
        method: 'get',
        path: '/pet',
        servers: undefined,
        descriptionName: 'cats',
        pathParameters: [],
      });
    });

    it('should return the operation if it exists in sourceDescriptions', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationPath: '$sourceDescriptions.cats#/paths/~1pet/get',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPet',
        method: 'get',
        path: '/pet',
        servers: undefined,
        descriptionName: 'cats',
        pathParameters: [],
      });
    });

    it('should decode the percent-encoded characters of the pointer', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationPath: '$sourceDescriptions.cats#/paths/~1pet~1%7BpetId%7D/get',
        },
        context
      );

      expect(operation).toMatchObject({ operationId: 'getPetById', path: '/pet/{petId}' });
    });

    it('should find a path that is written with percent-encoded characters', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationPath: '$sourceDescriptions.cafe#/paths/~1menu~1iced%20tea/get',
        },
        {
          $sourceDescriptions: {
            cafe: { paths: { '/menu/iced%20tea': { get: { operationId: 'getIcedTea' } } } },
          },
          sourceDescriptions: [{ name: 'cafe', type: 'openapi', url: 'cafe.yaml' }],
        } as unknown as TestContext
      );

      expect(operation).toMatchObject({ operationId: 'getIcedTea', path: '/menu/iced%20tea' });
    });

    it('should not look for a missing operation in a path that differs only in encoding', () => {
      expect(() =>
        getOperationFromDescriptionBySource(
          {
            operationPath: '$sourceDescriptions.cafe#/paths/~1menu~1iced%20tea/post',
          },
          {
            $sourceDescriptions: {
              cafe: {
                paths: {
                  '/menu/iced%20tea': { get: { operationId: 'getIcedTea' } },
                  '/menu/iced tea': { post: { operationId: 'createIcedTea' } },
                },
              },
            },
            sourceDescriptions: [{ name: 'cafe', type: 'openapi', url: 'cafe.yaml' }],
          } as unknown as TestContext
        )
      ).toThrow('Invalid reference token: post');
    });

    it('should throw an error if description does not exist in sourceDescriptions', () => {
      const description =
        'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/not-existing.yaml';
      const operationPath = `${description}#/paths/~1pet/post`;
      expect(() => getOperationFromDescriptionBySource({ operationPath }, context)).toThrow(
        `Unknown operationPath ${red(operationPath)}. API description ${red(description)} is not listed in 'sourceDescriptions' workflow section.`
      );
    });

    it('should throw an error if operation does not exist', () => {
      expect(() =>
        getOperationFromDescriptionBySource(
          {
            operationPath:
              'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml#/paths/~1not-existing/get',
          },
          context
        )
      ).toThrow('Invalid reference token: /not-existing');
    });

    it('should throw an error if described sourceDescriptions missing', () => {
      const context = {
        $sourceDescriptions: {
          cats: {
            paths: {
              '/pet': {
                get: {
                  operationId: 'getPet',
                },
                post: {
                  operationId: 'postPet',
                },
              },
              '/pet/{petId}': {
                get: {
                  operationId: 'cats.getPetById}',
                },
                delete: {
                  operationId: 'deletePetById',
                },
              },
            },
          },
        },
      } as unknown as TestContext;
      expect(() =>
        getOperationFromDescriptionBySource(
          {
            operationPath:
              'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml#/paths/~1not-existing/get',
          },
          context
        )
      ).toThrow('Missing described sourceDescriptions');
    });

    it('should throw an error if Invalid fragment identifier', () => {
      const operationPath =
        'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml#/not-existing';
      expect(() => getOperationFromDescriptionBySource({ operationPath }, context)).toThrow(
        `Invalid fragment identifier: /not-existing at operationPath ${red(operationPath)}.`
      );
    });

    it('should return the operation if it exists based on autogenerated operationId', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationPath:
            'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml#/paths/~1pet~1{petId}/get',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPetById',
        method: 'get',
        path: '/pet/{petId}',
        servers: undefined,
        descriptionName: 'cats',
        pathParameters: [],
      });
    });
  });

  describe('when operationId is provided', () => {
    it('should return the operation if it exists', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationId: 'cats.getPet',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPet',
        method: 'get',
        path: '/pet',
        descriptionName: 'cats',
        pathParameters: [],
        servers: undefined,
      });
    });

    it('should return the operation from the description that defines it if operationId does not have dot notation', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationId: 'getPet',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPet',
        method: 'get',
        path: '/pet',
        descriptionName: 'cats',
        pathParameters: [],
        servers: undefined,
      });
    });

    it('should look up an operationId without dot notation only in openapi descriptions', () => {
      const context = {
        $sourceDescriptions: {
          // the arazzo description comes first, as when it finishes loading first
          oauth: { arazzo: '1.0.1', workflows: [] },
          cafe: {
            paths: {
              '/orders': {
                get: {
                  operationId: 'listOrders',
                },
              },
            },
          },
        },
        sourceDescriptions: [
          { name: 'cafe', type: 'openapi', url: 'https://cafe.redocly.com/openapi.yaml' },
          { name: 'oauth', type: 'arazzo', url: './oauth.arazzo.yaml' },
        ],
      } as unknown as TestContext;

      const operation = getOperationFromDescriptionBySource({ operationId: 'listOrders' }, context);

      expect(operation).toEqual({
        operationId: 'listOrders',
        method: 'get',
        path: '/orders',
        descriptionName: 'cafe',
        pathParameters: [],
        servers: undefined,
      });
    });

    it('should return the operation if it exists based on autogenerated operationId', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationId: 'cats.getPetById',
        },
        context
      );

      expect(operation).toEqual({
        operationId: 'getPetById',
        method: 'get',
        path: '/pet/{petId}',
        descriptionName: 'cats',
        pathParameters: [],
        servers: undefined,
      });
    });

    it('should throw an error if the operation does not exist', () => {
      expect(() =>
        getOperationFromDescriptionBySource({ operationId: 'cats.getPetByStatus' }, context)
      ).toThrow(`Unknown operationId ${red('getPetByStatus')} at ${red('cats.getPetByStatus')}.`);
    });

    it('should throw an error if the description does not exist', () => {
      expect(() =>
        getOperationFromDescriptionBySource({ operationId: 'catss.getPetByStatus' }, context)
      ).toThrow(
        `Unknown description name ${red('catss')} at ${red('catss.getPetByStatus')}. Available descriptions: cats.`
      );
    });

    it('should throw an error if the operation does not exist and a path item is empty', () => {
      const context = {
        $sourceDescriptions: {
          cats: {
            paths: {
              '/create': undefined,
            },
          },
        },
        sourceDescriptions: [
          {
            name: 'cats',
            type: 'openapi',
            url: 'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml',
          },
        ],
      } as unknown as TestContext;

      expect(() =>
        getOperationFromDescriptionBySource({ operationId: 'cats.create' }, context)
      ).toThrow(`Unknown operationId ${red('create')} at ${red('cats.create')}.`);
    });

    it('should throw an error if the operation does not exist and the description has no paths', () => {
      const context = {
        $sourceDescriptions: {
          cats: {},
        },
        sourceDescriptions: [
          {
            name: 'cats',
            type: 'openapi',
            url: 'https://raw.githubusercontent.com/swagger-api/swagger-petstore/master/src/main/resources/openapi.yaml',
          },
        ],
      } as unknown as TestContext;

      expect(() =>
        getOperationFromDescriptionBySource({ operationId: 'cats.create' }, context)
      ).toThrow(`Unknown operationId ${red('create')} at ${red('cats.create')}.`);
    });

    it('should return operation if it exists from single description when operationId is like $sourceDescriptions.DESCRIPTION_NAME.OPERATION_ID', () => {
      const operation = getOperationFromDescriptionBySource(
        {
          operationId: '$sourceDescriptions.cats.getPet',
        },
        context
      );

      expect(operation).toEqual({
        descriptionName: 'cats',
        operationId: 'getPet',
        method: 'get',
        path: '/pet',
        pathParameters: [],
        servers: undefined,
      });
    });
  });

  describe('when exactly one sourceDescription is provided', () => {
    it('should return undefined if it exists from single description', () => {
      const context = {
        $sourceDescriptions: {
          cats: {
            paths: {
              '/pet': {
                get: {
                  operationId: 'getPet',
                },
                post: {
                  operationId: 'postPet',
                },
              },
              '/pet/{petId}': {
                get: {
                  operationId: 'cats.getPetById',
                },
                delete: {
                  operationId: 'deletePetById',
                },
              },
            },
          },
        },
        sourceDescriptions: [],
      } as unknown as TestContext;

      const operation = getOperationFromDescriptionBySource(
        {
          path: '/pet',
          method: 'get',
        } as unknown as DescriptionSource,
        context
      );

      expect(operation).toEqual(undefined);
    });
  });

  describe('when source is not provided', () => {
    it('should return undefined', () => {
      const operation = getOperationFromDescriptionBySource({}, context);
      expect(operation).toEqual(undefined);
    });
  });
});

describe('getOperationFromDescription', () => {
  const descriptionPaths = {
    '/pet': {
      get: {
        operationId: 'getPet',
      },
      post: {
        operationId: 'postPet',
      },
    },
    '/pet/{petId}': {
      get: {
        operationId: 'getPetById',
      },
      delete: {
        operationId: 'deletePetById',
      },
    },
  };

  it('should return the operation if it exists', () => {
    const operation = getOperationFromDescription('/pet', 'get', descriptionPaths);

    expect(operation).toEqual({
      operationId: 'getPet',
    });
  });

  it('should return {} if the operation does not exist', () => {
    const operation = getOperationFromDescription('/pet', 'delete', descriptionPaths);

    expect(operation).toEqual(undefined);
  });
});
