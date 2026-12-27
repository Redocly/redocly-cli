import type { SourceDescriptionCoverage } from '@redocly/respect-core';

import { stripAnsiCodes } from '../../../utils/strip-ansi-codes.js';
import { formatOperationsCoverage } from '../display-coverage-table.js';

describe('formatOperationsCoverage', () => {
  it('should fit the width: wrap a long path and a long list, and name at most ten items of a list', () => {
    const menuItemProperties = [
      'id',
      'name',
      'description',
      'price',
      'currency',
      'category',
      'isAvailable',
      'photoUrl',
      'allergens',
      'allergens[].name',
      'nutrition',
      'nutrition.calories',
    ];
    const description: SourceDescriptionCoverage = {
      name: 'cafe',
      url: 'cafe.yaml',
      totals: {
        operations: { covered: 1, total: 2 },
        parameters: { covered: 1, total: 8 },
        properties: { covered: 1, total: 15 },
        responses: { covered: 1, total: 4 },
      },
      operations: [
        {
          method: 'GET',
          path: '/menu',
          operationId: 'listMenuItems',
          covered: [
            { kind: 'operation' },
            { kind: 'parameter', in: 'query', name: 'limit' },
            { kind: 'response', status: '200' },
            { kind: 'property', target: 'response', status: '200', path: 'items' },
          ],
          missing: [
            { kind: 'parameter', in: 'query', name: 'search' },
            { kind: 'parameter', in: 'query', name: 'category' },
            { kind: 'parameter', in: 'query', name: 'includeUnavailable' },
            { kind: 'parameter', in: 'header', name: 'Accept-Language' },
            { kind: 'response', status: '400' },
            ...menuItemProperties.map((property) => ({
              kind: 'property' as const,
              target: 'response' as const,
              status: '200',
              path: `items[].${property}`,
            })),
            { kind: 'property', target: 'response', status: '400', path: 'title' },
          ],
        },
        {
          method: 'DELETE',
          path: '/orders/{orderId}/items/{orderItemId}/customizations/{customizationId}',
          operationId: 'deleteOrderItemCustomization',
          covered: [],
          missing: [
            { kind: 'operation' },
            { kind: 'parameter', in: 'path', name: 'orderId' },
            { kind: 'parameter', in: 'path', name: 'orderItemId' },
            { kind: 'parameter', in: 'path', name: 'customizationId' },
            { kind: 'response', status: '204' },
            { kind: 'response', status: '404' },
          ],
          missingProperties: 2,
        },
      ],
    };

    expect(stripAnsiCodes(formatOperationsCoverage('cafe', description, 110)))
      .toMatchInlineSnapshot(`
      "Operations of cafe              Parameters  Response codes  Schema properties  Not covered
      --------------------------------------------------------------------------------------------------------------
      GET    /menu                           1/5             1/2               1/14  query parameters: search,
                                                                                       category, includeUnavailable
                                                                                     header parameters:
                                                                                       Accept-Language
                                                                                     response codes: 400
                                                                                     200 body: items[].id,
                                                                                       items[].name,
                                                                                       items[].description,
                                                                                       items[].price,
                                                                                       items[].currency,
                                                                                       items[].category,
                                                                                       items[].isAvailable,
                                                                                       items[].photoUrl,
                                                                                       items[].allergens,
                                                                                       items[].allergens[].name, and
                                                                                       2 more
      DELETE /orders/{orderId}/items         0/3             0/2                0/2  not called
             /{orderItemId}
             /customizations
             /{customizationId}
      --------------------------------------------------------------------------------------------------------------
      All operations                         1/8             1/4               1/15  1 of 2 operations called
      "
    `);
  });
});
