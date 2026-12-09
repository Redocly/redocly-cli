import type { SourceDescriptionCoverage } from '@redocly/respect-core';

import { stripAnsiCodes } from '../../../utils/strip-ansi-codes.js';
import { formatOperationsCoverage } from '../display-coverage-table.js';

describe('formatOperationsCoverage', () => {
  it('should continue the not covered items on the next line when they do not fit the width', () => {
    const description: SourceDescriptionCoverage = {
      name: 'cafe',
      url: 'cafe.yaml',
      totals: {
        operations: { covered: 1, total: 2 },
        parameters: { covered: 1, total: 6 },
        properties: { covered: 2, total: 6 },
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
            { kind: 'property', target: 'response', status: '200', path: 'items[].id' },
          ],
          missing: [
            { kind: 'parameter', in: 'query', name: 'search' },
            { kind: 'parameter', in: 'query', name: 'category' },
            { kind: 'parameter', in: 'query', name: 'includeUnavailable' },
            { kind: 'parameter', in: 'header', name: 'Accept-Language' },
            { kind: 'response', status: '400' },
            { kind: 'property', target: 'response', status: '200', path: 'items[].price' },
            { kind: 'property', target: 'response', status: '400', path: 'title' },
          ],
        },
        {
          method: 'DELETE',
          path: '/orders/{orderId}',
          operationId: 'deleteOrder',
          covered: [],
          missing: [
            { kind: 'operation' },
            { kind: 'parameter', in: 'path', name: 'orderId' },
            { kind: 'response', status: '204' },
            { kind: 'response', status: '404' },
          ],
          missingProperties: 2,
        },
      ],
    };

    expect(stripAnsiCodes(formatOperationsCoverage('cafe', description, 96)))
      .toMatchInlineSnapshot(`
        "Operations of cafe        Parameters  Response codes  Schema properties  Not covered
        ------------------------------------------------------------------------------------------------
        GET    /menu                     1/5             1/2                2/4  query parameters: search, category, includeUnavailable
                                                                                 header parameters: Accept-Language
                                                                                 response codes: 400
                                                                                 200 body: items[].price
        DELETE /orders/{orderId}         0/1             0/2                0/2  not called
        ------------------------------------------------------------------------------------------------
        All operations                   1/6             1/4                2/6  1 of 2 operations called
        "
      `);
  });
});
