import { logger } from '@redocly/openapi-core';

import type { OperationDetails } from '../../description-parser/get-operation-from-description.js';
import { getRequestDataFromOpenApi } from '../../description-parser/get-request-data-from-openapi.js';

describe('getRequestDataFromOpenApi', () => {
  it('should pass x-allowReserved only on query parameters where it is set', () => {
    const operation = {
      method: 'get',
      path: '/search/{scope}',
      descriptionName: 'test',
      pathParameters: [],
      parameters: [
        {
          name: 'scope',
          in: 'path',
          required: true,
          allowReserved: true,
          schema: { type: 'string' },
        },
        {
          name: 'filter',
          in: 'query',
          required: true,
          allowReserved: true,
          schema: { type: 'string' },
        },
        {
          name: 'page',
          in: 'query',
          required: true,
          example: 1,
          schema: { type: 'integer' },
        },
      ],
      responses: {},
    } as OperationDetails;

    const result = getRequestDataFromOpenApi(operation, logger);

    const filterParam = result.parameters.find((p) => p.name === 'filter');
    expect(filterParam?.allowReserved).toBe(true);

    const pageParam = result.parameters.find((p) => p.name === 'page');
    expect(pageParam).toBeDefined();
    expect(pageParam?.allowReserved).toBeUndefined();

    const scopeParam = result.parameters.find((p) => p.name === 'scope');
    expect(scopeParam).toBeDefined();
    expect(scopeParam?.allowReserved).toBeUndefined();
  });

  it('should take the example of a querystring parameter before the example of its media type', () => {
    const { parameters } = getRequestDataFromOpenApi(
      {
        method: 'get',
        path: '/menu',
        descriptionName: 'cafe',
        pathParameters: [],
        parameters: [
          {
            name: 'filters',
            in: 'querystring',
            required: true,
            example: 'search=iced+%2B+latte&limit=2',
            content: {
              'application/x-www-form-urlencoded': { example: { search: 'tiramisu' } },
            },
          },
        ],
        responses: {},
      } as OperationDetails,
      logger
    );

    expect(parameters).toEqual([
      { name: 'filters', in: 'querystring', value: 'search=iced+%2B+latte&limit=2' },
    ]);
  });

  it('should serialize the example of a required querystring parameter by its media type', () => {
    const getQuerystringParameter = (mediaType: string) =>
      getRequestDataFromOpenApi(
        {
          method: 'get',
          path: '/menu',
          descriptionName: 'cafe',
          pathParameters: [],
          parameters: [
            {
              name: 'filters',
              in: 'querystring',
              required: true,
              content: {
                [mediaType]: {
                  example: { search: 'iced latte', tags: ['hot', 'iced'], page: { limit: 2 } },
                },
              },
            },
          ],
          responses: {},
        } as OperationDetails,
        logger
      ).parameters;

    expect(getQuerystringParameter('application/x-www-form-urlencoded; charset=utf-8')).toEqual([
      {
        name: 'filters',
        in: 'querystring',
        value: 'search=iced+latte&tags=hot&tags=iced&page=%7B%22limit%22%3A2%7D',
      },
    ]);
    expect(getQuerystringParameter('application/json')).toEqual([
      {
        name: 'filters',
        in: 'querystring',
        value: '{"search":"iced latte","tags":["hot","iced"],"page":{"limit":2}}',
      },
    ]);
  });
});
