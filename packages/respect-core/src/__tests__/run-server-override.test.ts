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
  'https://example.com/apis/order.arazzo.yaml': outdent`
    arazzo: 1.0.1
    info:
      title: Redocly Cafe order
      version: 1.0.0
    sourceDescriptions:
      - name: cafe-api
        type: openapi
        url: ./cafe.yaml
      - name: menu-workflows
        type: arazzo
        url: ./workflows/menu.arazzo.yaml
    workflows:
      - workflowId: order
        steps:
          - stepId: list-menu-items
            operationId: $sourceDescriptions.cafe-api.listMenuItems
          - stepId: list-menu-items-in-other-file
            workflowId: $sourceDescriptions.menu-workflows.list-menu
  `,
  // names the same API differently
  'https://example.com/apis/workflows/menu.arazzo.yaml': outdent`
    arazzo: 1.0.1
    info:
      title: Redocly Cafe menu
      version: 1.0.0
    sourceDescriptions:
      - name: menu-api
        type: openapi
        url: ../cafe.yaml
    workflows:
      - workflowId: list-menu
        steps:
          - stepId: list-menu-items
            operationId: listMenuItems
  `,
  'https://example.com/apis/cafe.yaml': outdent`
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

describe('run with a server override', () => {
  async function runOrder({ server, logger }: { server: string[]; logger: LoggerInterface }) {
    const apiFetch = vi.fn(async () => new Response(null, { status: 200 }));

    const [result] = await run({
      files: ['https://example.com/apis/order.arazzo.yaml'],
      server,
      config: await createConfig({}),
      maxSteps: 100,
      maxFetchTimeout: 40_000,
      requestFileLoader: { getFileBody: vi.fn() },
      logger,
      fetch: apiFetch,
      externalRefResolver: new BaseResolver({
        http: {
          headers: [],
          customFetch: async (url: string) =>
            new Response(DESCRIPTIONS[url], { headers: { 'content-type': 'application/yaml' } }),
        },
      }),
      skipLint: true,
    });

    return { result, requestUrls: apiFetch.mock.calls.map(([url]: unknown[]) => String(url)) };
  }

  it('overrides the server of a description by its URL in every Arazzo file', async () => {
    const { result, requestUrls } = await runOrder({
      server: ['https://example.com/apis/cafe.yaml=https://mock.example.com'],
      logger: SILENT_LOGGER,
    });

    expect(result.hasProblems).toBe(false);
    expect(requestUrls).toEqual(['https://mock.example.com/menu', 'https://mock.example.com/menu']);
  });

  it('warns about an override that matches no description of the called Arazzo files', async () => {
    const warn = vi.fn();

    await runOrder({
      server: [
        'https://example.com/apis/cafe.yaml=https://mock.example.com',
        // the name that only the called Arazzo file uses
        'menu-api=https://mock.example.com',
        './cafe.yaml=https://mock.example.com',
      ],
      logger: { ...SILENT_LOGGER, warn },
    });

    expect(warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "The --server override for "./cafe.yaml" was not used: no API description in this run has this name, URL, or path. Write a path relative to the working directory, not to the Arazzo file.
      ",
        ],
      ]
    `);
  });
});
