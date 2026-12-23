import { BaseResolver, createConfig, type LoggerInterface } from '@redocly/openapi-core';
import { outdent } from 'outdent';

import { run } from '../run.js';

const SILENT_LOGGER: LoggerInterface = {
  info: () => {},
  warn: () => {},
  output: () => {},
  error: () => {},
  printNewLine: () => {},
  printSeparator: () => {},
  indent: (text) => text,
};

const DESCRIPTIONS: Record<string, string> = {
  'https://example.com/menu.arazzo.yaml': outdent`
    arazzo: 1.0.1
    info:
      title: Redocly Cafe menu
      version: 1.0.0
    sourceDescriptions:
      - name: cafe-api
        type: openapi
        url: ./cafe.yaml
    workflows:
      - workflowId: list-all-pages
        inputs:
          type: object
          properties:
            after:
              type: string
              default: page-1
        steps:
          - stepId: list-page
            operationId: listMenuItems
            parameters:
              - name: after
                in: query
                value: $inputs.after
            outputs:
              endCursor: $response.body#/endCursor
            onSuccess:
              - name: last-page
                type: end
                criteria:
                  - condition: $response.body#/hasNextPage == false
          - stepId: list-next-pages
            workflowId: list-all-pages
            parameters:
              - name: after
                value: $steps.list-page.outputs.endCursor
      - workflowId: wait-for-menu
        steps:
          - stepId: list-empty-menu
            workflowId: list-empty-menu
            onFailure:
              - name: start-again
                type: goto
                workflowId: wait-for-menu
      - workflowId: list-empty-menu
        steps:
          - stepId: list-menu-items
            operationId: listMenuItems
            successCriteria:
              - condition: $statusCode == 404
  `,
  'https://example.com/cafe.yaml': outdent`
    openapi: 3.1.0
    info:
      title: Redocly Cafe
      version: 1.0.0
    servers:
      - url: https://api.cafe.redocly.com
    paths:
      /menu:
        get:
          operationId: listMenuItems
          parameters:
            - name: after
              in: query
              schema:
                type: string
          responses:
            '200':
              description: Successful operation.
  `,
};

async function runMenuWorkflow({ workflow, maxSteps }: { workflow: string; maxSteps: number }) {
  const requestedUrls: string[] = [];
  const [result] = await run({
    files: ['https://example.com/menu.arazzo.yaml'],
    workflow: [workflow],
    config: await createConfig({}),
    maxSteps,
    maxFetchTimeout: 40_000,
    requestFileLoader: { getFileBody: vi.fn() },
    logger: SILENT_LOGGER,
    fetch: async (url) => {
      requestedUrls.push(String(url));
      const isLastPage = String(url).endsWith('after=page-2');
      return Response.json({ endCursor: 'page-2', hasNextPage: !isLastPage });
    },
    externalRefResolver: new BaseResolver({
      http: {
        headers: [],
        customFetch: async (url: string) =>
          new Response(DESCRIPTIONS[url], { headers: { 'content-type': 'application/yaml' } }),
      },
    }),
    skipLint: true,
  });

  return { hasProblems: result.hasProblems, requestedUrls };
}

describe('run a workflow that starts itself again', () => {
  it('runs a workflow that calls itself until its end action', async () => {
    expect(await runMenuWorkflow({ workflow: 'list-all-pages', maxSteps: 10 })).toEqual({
      hasProblems: false,
      requestedUrls: [
        'https://api.cafe.redocly.com/menu?after=page-1',
        'https://api.cafe.redocly.com/menu?after=page-2',
      ],
    });
  });

  it('ends at the maximum number of steps when a failure action starts the workflow again', async () => {
    expect(await runMenuWorkflow({ workflow: 'wait-for-menu', maxSteps: 2 })).toEqual({
      hasProblems: true,
      requestedUrls: ['https://api.cafe.redocly.com/menu', 'https://api.cafe.redocly.com/menu'],
    });
  });
});
