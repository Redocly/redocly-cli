import { parseYaml } from '@redocly/openapi-core';
import { outdent } from 'outdent';

import { getRecommendations } from '../recommendations.js';
import { simulateScore } from '../simulate.js';
import type { DocumentMetrics, OperationMetrics } from '../types.js';
import { collectDocumentMetrics } from './collect-metrics-helper.js';

function makeMetrics(overrides: Partial<OperationMetrics> = {}): OperationMetrics {
  return {
    path: '/items',
    method: 'get',
    parameterCount: 0,
    requiredParameterCount: 0,
    paramsWithDescription: 0,
    requestBodyPresent: false,
    topLevelWritableFieldCount: 0,
    maxRequestSchemaDepth: 0,
    maxResponseSchemaDepth: 1,
    polymorphismCount: 0,
    anyOfCount: 0,
    hasDiscriminator: false,
    operationDescriptionPresent: true,
    schemaPropertiesWithDescription: 2,
    totalSchemaProperties: 2,
    constraintCount: 2,
    requestExamplePresent: false,
    responseExamplePresent: true,
    responseBodyPresent: true,
    structuredErrorResponseCount: 1,
    totalErrorResponses: 1,
    ambiguousIdentifierCount: 0,
    refsUsed: new Set(),
    editTargets: {
      constraint: [],
      'operation-description': [],
      'parameter-description': [],
      'property-description': [],
      'request-example': [],
      'response-example': [],
      'structured-error': [],
    },
    ...overrides,
  };
}

function makeDocument(operations: Record<string, OperationMetrics>): DocumentMetrics {
  return {
    operationCount: Object.keys(operations).length,
    operations: new Map(Object.entries(operations)),
  };
}

describe('getRecommendations', () => {
  it('ranks the edits by impact and leaves constraints out of the reachable score', () => {
    const document = makeDocument({
      listItems: makeMetrics({
        operationId: 'listItems',
        constraintCount: 0,
        responseExamplePresent: false,
      }),
      createItem: makeMetrics({
        method: 'post',
        operationId: 'createItem',
        requestBodyPresent: true,
      }),
    });

    const { reachableScore, recommendations } = getRecommendations(
      document,
      new Map(),
      simulateScore(document, new Map(), [])
    );

    expect(recommendations.map(({ kind, impact, safe }) => ({ kind, impact, safe })))
      .toMatchInlineSnapshot(`
        [
          {
            "impact": 8.1,
            "kind": "response-example",
            "safe": true,
          },
          {
            "impact": 5.4,
            "kind": "constraint",
            "safe": false,
          },
          {
            "impact": 4,
            "kind": "request-example",
            "safe": true,
          },
        ]
      `);
    expect(reachableScore).toBe(
      simulateScore(document, new Map(), ['request-example', 'response-example'])
    );
  });

  it('recommends nothing for a fully documented document', () => {
    const document = makeDocument({
      createItem: makeMetrics({
        method: 'post',
        requestBodyPresent: true,
        requestExamplePresent: true,
      }),
    });

    const { recommendations, designFindings } = getRecommendations(
      document,
      new Map(),
      simulateScore(document, new Map(), [])
    );

    expect(recommendations).toEqual([]);
    expect(designFindings).toEqual([]);
  });

  it('recommends no response example for an operation without a response body', () => {
    const document = makeDocument({
      receiveHook: makeMetrics({
        method: 'post',
        responseBodyPresent: false,
        responseExamplePresent: false,
      }),
    });

    const { recommendations } = getRecommendations(
      document,
      new Map(),
      simulateScore(document, new Map(), [])
    );

    expect(recommendations).toEqual([]);
  });

  it('counts a property that several operations share once', async () => {
    const { metrics } = await collectDocumentMetrics(
      parseYaml(outdent`
        openapi: 3.0.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /menu/{menuItemId}:
            get:
              operationId: getMenuItem
              description: Retrieve a menu item.
              responses:
                '200':
                  description: Menu item.
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Beverage'
                      example:
                        name: Espresso
            delete:
              operationId: deleteMenuItem
              description: Delete a menu item.
              responses:
                '200':
                  description: Deleted menu item.
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Beverage'
                      example:
                        name: Espresso
        components:
          schemas:
            Beverage:
              type: object
              properties:
                name:
                  type: string
                  minLength: 1
      `) as Record<string, unknown>
    );

    const { recommendations } = getRecommendations(
      metrics,
      new Map(),
      simulateScore(metrics, new Map(), [])
    );

    expect(recommendations.find(({ kind }) => kind === 'property-description'))
      .toMatchInlineSnapshot(`
        {
          "count": 1,
          "impact": 8.1,
          "kind": "property-description",
          "operations": [
            {
              "method": "get",
              "operationId": "getMenuItem",
              "path": "/menu/{menuItemId}",
            },
            {
              "method": "delete",
              "operationId": "deleteMenuItem",
              "path": "/menu/{menuItemId}",
            },
          ],
          "safe": true,
          "subscore": "documentationQuality",
        }
      `);
  });

  it('counts an empty description next to a shared parameter $ref once', async () => {
    const { metrics } = await collectDocumentMetrics(
      parseYaml(outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /menu/{menuItemId}:
            parameters:
              - $ref: '#/components/parameters/MenuItemId'
                description: ''
            get:
              operationId: getMenuItem
              description: Retrieve a menu item.
              responses:
                '204':
                  description: No content.
            delete:
              operationId: deleteMenuItem
              description: Delete a menu item.
              responses:
                '204':
                  description: No content.
        components:
          parameters:
            MenuItemId:
              name: menuItemId
              in: path
              required: true
              description: The ID of the menu item.
      `) as Record<string, unknown>,
      { specVersion: 'oas3_1' }
    );

    const { recommendations } = getRecommendations(
      metrics,
      new Map(),
      simulateScore(metrics, new Map(), [])
    );
    const parameterDescription = recommendations.find(
      ({ kind }) => kind === 'parameter-description'
    );

    expect(parameterDescription?.count).toBe(1);
    expect(parameterDescription?.operations).toHaveLength(2);
  });

  it('counts each boolean property schema as its own place', async () => {
    const { metrics } = await collectDocumentMetrics(
      parseYaml(outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /menu:
            get:
              operationId: listMenuItems
              description: List the menu items.
              responses:
                '200':
                  description: Menu items.
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          name:
                            type: string
                          metadata: true
                          extra: true
                      example:
                        name: Espresso
      `) as Record<string, unknown>,
      { specVersion: 'oas3_1' }
    );

    const { recommendations } = getRecommendations(
      metrics,
      new Map(),
      simulateScore(metrics, new Map(), [])
    );

    expect(recommendations.find(({ kind }) => kind === 'property-description')?.count).toBe(3);
  });
});
