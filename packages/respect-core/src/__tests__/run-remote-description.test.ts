import { BaseResolver, createConfig, type LoggerInterface } from '@redocly/openapi-core';
import { outdent } from 'outdent';

import { run, type RespectOptions } from '../run.js';
import type { Step, WorkflowExecutionResult } from '../types.js';

const SILENT_LOGGER: LoggerInterface = {
  info: () => {},
  warn: () => {},
  output: () => {},
  error: () => {},
  printNewLine: () => {},
  printSeparator: () => {},
  indent: (text) => text,
};

const ROOT_URL = 'https://example.com/apis/root.arazzo.yaml';

function rootDescription(menuWorkflowsUrl: string) {
  return outdent`
    arazzo: 1.0.1
    info:
      title: Redocly Cafe
      version: 1.0.0
    sourceDescriptions:
      - name: menu-workflows
        type: arazzo
        url: ${menuWorkflowsUrl}
    workflows:
      - workflowId: create-menu-item
        steps:
          - stepId: add-item
            workflowId: $sourceDescriptions.menu-workflows.add-menu-item
  `;
}

const MENU_WORKFLOWS = outdent`
  arazzo: 1.0.1
  info:
    title: Redocly Cafe menu
    version: 1.0.0
  sourceDescriptions:
    - name: cafe-api
      type: openapi
      url: ./cafe.yaml
  workflows:
    - workflowId: add-menu-item
      steps:
        - stepId: upload-photo
          x-operation:
            url: https://api.cafe.redocly.com/menu
            method: post
          requestBody:
            contentType: application/octet-stream
            payload: $file('/etc/hosts')
`;

const CAFE_API = outdent`
  openapi: 3.1.0
  info:
    title: Redocly Cafe
    version: 1.0.0
  servers:
    - url: https://api.cafe.redocly.com
  paths: {}
`;

async function runOptions(remoteDocuments: Record<string, string>, rootUrl = ROOT_URL) {
  const descriptionFetch = vi.fn(
    async (url: string) =>
      new Response(remoteDocuments[url], { headers: { 'content-type': 'application/yaml' } })
  );
  const options: RespectOptions = {
    files: [rootUrl],
    config: await createConfig({}),
    maxSteps: 100,
    maxFetchTimeout: 40_000,
    requestFileLoader: { getFileBody: vi.fn() },
    logger: SILENT_LOGGER,
    fetch: vi.fn(),
    externalRefResolver: new BaseResolver({
      http: { headers: [], customFetch: descriptionFetch },
    }),
    skipLint: true,
  };

  return { options, descriptionFetch };
}

describe('run a description loaded from a URL', () => {
  it('loads an Arazzo source description from the same host and sends no local file', async () => {
    const { options, descriptionFetch } = await runOptions({
      [ROOT_URL]: rootDescription('/local/menu.arazzo.yaml'),
      'https://example.com/local/menu.arazzo.yaml': MENU_WORKFLOWS,
      'https://example.com/local/cafe.yaml': CAFE_API,
    });

    const [result] = await run(options);

    expect(descriptionFetch).toHaveBeenCalledWith(
      'https://example.com/local/menu.arazzo.yaml',
      expect.anything()
    );
    expect(options.requestFileLoader.getFileBody).not.toHaveBeenCalled();
    expect(options.fetch).not.toHaveBeenCalled();

    const menuWorkflow = result.executedWorkflows[0].executedSteps[0] as WorkflowExecutionResult;
    expect((menuWorkflow.executedSteps[0] as Step).checks[0].message).toBe(
      "A remote document can't load the local file /etc/hosts with $file()."
    );
  });

  it.each([`${ROOT_URL}?download`, 'https://example.com/apis/root?version=2'])(
    'runs the description loaded from %s',
    async (rootUrl) => {
      const { options } = await runOptions(
        {
          [rootUrl]: rootDescription('./menu.arazzo.yaml?download'),
          'https://example.com/apis/menu.arazzo.yaml?download': MENU_WORKFLOWS,
          'https://example.com/apis/cafe.yaml': CAFE_API,
        },
        rootUrl
      );

      const [result] = await run(options);

      expect(result.executedWorkflows).toMatchObject([{ workflowId: 'create-menu-item' }]);
    }
  );

  it('refuses an Arazzo source description that is a local file', async () => {
    const { options } = await runOptions({
      [ROOT_URL]: rootDescription('file:///local/menu.arazzo.yaml'),
    });

    await expect(run(options)).rejects.toThrow(
      "A remote document can't reference file:///local/menu.arazzo.yaml, which is a local file."
    );
  });
});
