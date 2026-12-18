import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { outdent } from 'outdent';

import { getParams, runCommandAsync } from '../../helpers.js';

const ORGANIZATION_ID = 'org_01h1s5z6vf2mm1mz3hevnn9va7';
const PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehm';
const PUBLISH_ID = 'pub_01jf2captefvs9bpg3v6twqqj9';
const COMMIT_SHA = 'f64ae8ea9dd7cf28822c471ea56b6d6765971305';
const SITE_URL = 'https://acme-docs.redocly.app';
const BUILD_URL = 'https://app.cloud.redocly.com/org/acme/project/docs/deployments/pb_1';
const PUBLISHES_PATH = `/api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/publishes`;
const PUBLISH_PATH = `${PUBLISHES_PATH}/${PUBLISH_ID}`;
const STATUS_PATH = '/api/orgs/acme/projects/docs/status';
const API_KEY = 'sk_test-api-key';

type RecordedRequest = {
  method: string;
  url: string;
  receivedAt: number;
  userAgent?: string;
  contentType?: string;
  body: Buffer;
};

type Answer = { status: number; body: unknown; headers?: Record<string, string> };

let server: Server;
let platformUrl: string;
let home: string;
let workspace: string;
let requests: RecordedRequest[];
// The answer to `GET <PUBLISH_PATH>`.
let polledPublish: Record<string, unknown>;
// The answers to the first polls, before `polledPublish`.
let pollAnswers: Answer[];

function publish(fields: Record<string, unknown> = {}) {
  return {
    id: PUBLISH_ID,
    target: 'production',
    status: 'building',
    hasChanges: true,
    commitSha: COMMIT_SHA,
    siteUrl: SITE_URL,
    buildUrl: null,
    ...fields,
  };
}

function answer(method: string, path: string): Answer {
  if (method === 'GET' && path === STATUS_PATH) {
    return {
      status: 200,
      body: {
        projectId: PROJECT_ID,
        projectSlug: 'docs',
        organizationId: ORGANIZATION_ID,
        organizationSlug: 'acme',
        gitConnected: false,
        canPublishProd: true,
        publishState: 'published',
        siteUrl: SITE_URL,
        commitSha: COMMIT_SHA,
        buildUrl: BUILD_URL,
      },
    };
  }
  if (method === 'POST' && path === PUBLISHES_PATH) {
    return { status: 201, body: publish() };
  }
  if (method === 'GET' && path === PUBLISH_PATH) {
    return pollAnswers.shift() ?? { status: 200, body: polledPublish };
  }
  return { status: 404, body: { title: 'Not Found' } };
}

beforeAll(async () => {
  server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    const method = request.method ?? '';
    const url = request.url ?? '';
    requests.push({
      method,
      url,
      receivedAt: Date.now(),
      userAgent: request.headers['user-agent'],
      contentType: request.headers['content-type'],
      body: Buffer.concat(chunks),
    });

    const { status, body, headers } = answer(method, new URL(url, platformUrl).pathname);
    response.writeHead(status, { 'content-type': 'application/json', ...headers });
    response.end(JSON.stringify(body));
  });
  // Refuses the tunnel that the telemetry asks a proxy for, so the tests send no usage data.
  server.on('connect', (_request, socket) => socket.destroy());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  platformUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  requests = [];
  pollAnswers = [];
  polledPublish = publish({ status: 'succeeded', buildUrl: BUILD_URL });
  home = realpathSync(mkdtempSync(join(tmpdir(), 'redocly-publish-home-')));
  workspace = realpathSync(mkdtempSync(join(tmpdir(), 'redocly-publish-')));
  writeFiles(workspace, { 'redocly.yaml': `residency: ${platformUrl}\n` });
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
});

function writeFiles(folder: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
}

// The whole output and the exit code, with the port of the test server replaced.
async function runCli(args: string[], env: Record<string, string> = {}) {
  const output = await runCommandAsync(
    'node',
    getParams(join(process.cwd(), 'packages/cli/lib/index.js'), args),
    {
      testPath: workspace,
      env: {
        HOME: home,
        USERPROFILE: home,
        REDOCLY_AUTHORIZATION: API_KEY,
        CI: '',
        NO_PROXY: '',
        no_proxy: '',
        ...env,
      },
    }
  );

  expect(output).not.toContain(API_KEY);
  return output.replaceAll(platformUrl, 'http://127.0.0.1:<port>');
}

// The decompressed files of the create call.
async function uploadedFiles() {
  const create = requests.find(({ method }) => method === 'POST');
  const form = await new Request(platformUrl, {
    method: 'POST',
    headers: { 'content-type': String(create?.contentType) },
    body: new Uint8Array(create?.body ?? []),
  }).formData();
  const files: Record<string, string> = {};

  for (const [name, value] of form) {
    const filePath = name.match(/^files\[(.*)\]$/)?.[1];
    if (filePath && value instanceof Blob) {
      files[filePath] = brotliDecompressSync(Buffer.from(await value.arrayBuffer())).toString();
    }
  }

  return files;
}

describe('project publish', () => {
  test('is not listed in the help of the project command', async () => {
    const output = await runCli(['project', '--help']);

    expect(output).toContain('clone');
    expect(output).not.toContain('publish');
  });

  test('uploads a folder without the files of the .gitignore files and the files that are never published', async () => {
    execFileSync('git', ['init', '-q', workspace]);
    writeFiles(workspace, {
      '.gitignore': '*.log\n',
      'docs/.gitignore': 'drafts/\n!.env\n',
      'docs/index.md': '# Cafe\n',
      'docs/debug.log': '',
      'docs/.env': 'TOKEN=secret\n',
      'docs/drafts/menu.md': '',
      'docs/guides/.gitignore': '/secret.md\n',
      'docs/guides/auth.md': '# Auth\n',
      'docs/guides/secret.md': '',
    });

    const output = await runCli(['project', 'publish', 'docs', '--project', 'acme/docs', '--prod']);

    expect(output).toMatchSnapshot();
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${STATUS_PATH}`,
      `POST ${PUBLISHES_PATH}?target=production`,
    ]);
    expect(await uploadedFiles()).toEqual({
      '.gitignore': 'drafts/\n!.env\n',
      'index.md': '# Cafe\n',
      'guides/.gitignore': '/secret.md\n',
      'guides/auth.md': '# Auth\n',
    });
  });

  test('bundles a single API description and uploads it as index.yaml', async () => {
    writeFiles(workspace, {
      'openapi.yaml': outdent`
        openapi: 3.1.0
        info:
          title: Cafe
          version: 1.0.0
        paths:
          /menu:
            get:
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        $ref: ./menu.yaml
      `,
      'menu.yaml': 'type: array\n',
    });

    const output = await runCli([
      'project',
      'publish',
      'openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
      '--format',
      'json',
    ]);

    expect(output).toMatchSnapshot();
    expect(await uploadedFiles()).toMatchSnapshot();
  });

  test('applies the overlays of an API alias, as bundle does', async () => {
    writeFiles(workspace, {
      'redocly.yaml': outdent`
        residency: ${platformUrl}
        apis:
          main:
            root: openapi.yaml
            overlays:
              - title.overlay.yaml
      `,
      'openapi.yaml': outdent`
        openapi: 3.1.0
        info:
          title: Cafe
          version: 1.0.0
        paths: {}
      `,
      'title.overlay.yaml': outdent`
        overlay: 1.0.0
        info:
          title: Public title
          version: 1.0.0
        actions:
          - target: $.info
            update:
              title: Cafe API
      `,
    });

    await runCli(['project', 'publish', 'main', '--project', 'acme/docs', '--prod']);

    expect((await uploadedFiles())['index.yaml']).toContain('title: Cafe API');
  });

  test('prints each problem of an API description that does not bundle', async () => {
    writeFiles(workspace, {
      'openapi.yaml': outdent`
        openapi: 3.1.0
        info:
          title: Cafe
          version: 1.0.0
        paths:
          /menu:
            $ref: ./menu.yaml
          /orders:
            $ref: ./orders.yaml
      `,
    });

    const output = await runCli([
      'project',
      'publish',
      'openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
      '--format',
      'json',
    ]);

    expect(output.replaceAll(workspace, '<workspace>')).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('refuses a file that is not an API description', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    const output = await runCli([
      'project',
      'publish',
      'index.md',
      '--project',
      'acme/docs',
      '--prod',
    ]);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('names the version of an API description that it does not support', async () => {
    writeFiles(workspace, { 'openapi.yaml': 'openapi: 4.0.0\ninfo:\n  title: Cafe\n' });

    const output = await runCli([
      'project',
      'publish',
      'openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
    ]);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('refuses an Overlay', async () => {
    writeFiles(workspace, {
      'overlay.yaml': outdent`
        overlay: 1.0.0
        info:
          title: Cafe overlay
          version: 1.0.0
        actions: []
      `,
    });

    const output = await runCli([
      'project',
      'publish',
      'overlay.yaml',
      '--project',
      'acme/docs',
      '--prod',
    ]);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('with --wait, gives the build errors of a failed build', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    polledPublish = publish({
      status: 'failed',
      failure: { reason: 'build', message: 'The build failed with 1 error.' },
      buildUrl: BUILD_URL,
      buildErrorCount: 1,
      buildErrors: [
        { file: 'index.md', line: 1, message: 'Link to ./menu.md is broken.', code: 'BROKEN_LINK' },
      ],
    });

    const output = await runCli([
      'project',
      'publish',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
      '--format',
      'json',
    ]);

    expect(output).toMatchSnapshot();
  });

  test('with --wait, keeps polling after a 503 for the time in Retry-After', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    pollAnswers = [
      { status: 503, body: { title: 'Service Unavailable' }, headers: { 'retry-after': '1' } },
    ];

    const output = await runCli([
      'project',
      'publish',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(output).toMatchSnapshot();
    const polls = requests.filter(({ method, url }) => method === 'GET' && url === PUBLISH_PATH);
    expect(polls).toHaveLength(2);
    // Retry-After and then the poll interval of 3 seconds.
    expect(polls[1].receivedAt - polls[0].receivedAt).toBeGreaterThanOrEqual(3900);
  });

  test('with --wait, gives the publish id and the commit when polling fails', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    pollAnswers = [{ status: 500, body: { title: 'Internal Server Error' } }];

    const output = await runCli([
      'project',
      'publish',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
      '--format',
      'json',
    ]);

    expect(output).toMatchSnapshot();
  });

  test('asks a person to log in when there are no credentials', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    const output = await runCli(
      ['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'],
      { REDOCLY_AUTHORIZATION: '' }
    );

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('refuses a --project value that is not <organization>/<project>', async () => {
    const output = await runCli(['project', 'publish', '--project', 'docs', '--prod']);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });
});

describe('project status', () => {
  test('reports the login, the project and the state of production', async () => {
    const output = await runCli([
      'project',
      'status',
      '--project',
      'acme/docs',
      '--format',
      'json',
    ]);

    expect(output).toMatchSnapshot();
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([`GET ${STATUS_PATH}`]);
    expect(requests[0].userAgent).toMatch(/^redocly-cli\/\S+ project status$/);
  });

  test('reads the state of production in a clone of the project', async () => {
    execFileSync('git', ['init', '-q', workspace]);
    execFileSync('git', [
      '-C',
      workspace,
      'remote',
      'add',
      'origin',
      `${platformUrl}/api/orgs/acme/projects/docs/git`,
    ]);

    const output = await runCli(['project', 'status', '--project', 'acme/docs']);

    expect(output).toMatchSnapshot();
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([`GET ${STATUS_PATH}`]);
  });

  test('does not check Git for an API alias with a URL root', async () => {
    execFileSync('git', ['init', '-q', workspace]);
    writeFiles(workspace, {
      'redocly.yaml': outdent`
        residency: ${platformUrl}
        apis:
          main:
            root: https://example.com/openapi.yaml
      `,
    });

    const output = await runCli(['project', 'status', 'main', '--format', 'json']);

    expect(output).toMatchSnapshot();
  });
});
