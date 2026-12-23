import { BaseResolver, createConfig, type LoggerInterface } from '@redocly/openapi-core';
import { outdent } from 'outdent';

import { run } from '../run.js';
import type { Step } from '../types.js';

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
      - workflowId: list-menu
        steps:
          - stepId: list-menu-items
            operationId: listMenuItems
            onSuccess:
              - name: finish
                type: end
                criteria:
                  - type: xpath
                    context: $response.body
                    condition: /menu/item
          - stepId: list-menu-items-again
            operationId: listMenuItems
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
          responses:
            '200':
              description: Successful operation.
  `,
};

describe('run without lint', () => {
  it('fails the step when an action has a criterion of a type that Respect does not support', async () => {
    const [result] = await run({
      files: ['https://example.com/menu.arazzo.yaml'],
      config: await createConfig({}),
      maxSteps: 100,
      maxFetchTimeout: 40_000,
      requestFileLoader: { getFileBody: vi.fn() },
      logger: SILENT_LOGGER,
      fetch: vi.fn(async () => new Response(null, { status: 200 })),
      externalRefResolver: new BaseResolver({
        http: {
          headers: [],
          customFetch: async (url: string) =>
            new Response(DESCRIPTIONS[url], { headers: { 'content-type': 'application/yaml' } }),
        },
      }),
      skipLint: true,
    });

    const steps = result.executedWorkflows[0].executedSteps as Step[];
    const failedChecks = steps.map(({ stepId, checks }) => ({
      stepId,
      failed: checks.flatMap(({ passed, message }) => (passed ? [] : [message])),
    }));

    expect(failedChecks).toMatchInlineSnapshot(`
      [
        {
          "failed": [
            "Cannot check the criteria of the end action finish: The \`xpath\` type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.",
          ],
          "stepId": "list-menu-items",
        },
      ]
    `);
  });
});
