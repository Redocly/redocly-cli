import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { outdent } from 'outdent';

import { getParams, runCommandAsync } from '../../helpers.js';

const ORGANIZATION_ID = 'org_01h1s5z6vf2mm1mz3hevnn9va7';
const PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehm';
const API_PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehn';
const PUBLISH_ID = 'pub_01jf2captefvs9bpg3v6twqqj9';
const COMMIT_SHA = 'f64ae8ea9dd7cf28822c471ea56b6d6765971305';
const SITE_URL = 'https://acme-docs.redocly.app';
const BUILD_URL = 'https://app.cloud.redocly.com/org/acme/project/docs/deployments/pb_1';
const PUBLISHES_PATH = `/api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/publishes`;
const PUBLISH_PATH = `${PUBLISHES_PATH}/${PUBLISH_ID}`;
const STATUS_PATH = '/api/orgs/acme/projects/docs/status';
const API_PUBLISHES_PATH = `/api/orgs/${ORGANIZATION_ID}/projects/${API_PROJECT_ID}/publishes`;
// The projects that the test server knows, by the path of their status.
const PROJECTS: Record<string, { id: string; slug: string }> = {
  [STATUS_PATH]: { id: PROJECT_ID, slug: 'docs' },
  [`/api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`]: { id: PROJECT_ID, slug: 'docs' },
  [`/api/orgs/acme/projects/cafe-api/status`]: { id: API_PROJECT_ID, slug: 'cafe-api' },
  [`/api/orgs/${ORGANIZATION_ID}/projects/${API_PROJECT_ID}/status`]: {
    id: API_PROJECT_ID,
    slug: 'cafe-api',
  },
};
const API_KEY = 'sk_test-api-key';

type RecordedRequest = {
  method: string;
  url: string;
  userAgent?: string;
  contentType?: string;
  body: Buffer;
};

type Answer = { status: number; body: unknown };

let server: Server;
let platformUrl: string;
let home: string;
let workspace: string;
let requests: RecordedRequest[];
// The answer to `GET <PUBLISH_PATH>`.
let polledPublish: Record<string, unknown>;
// The answers to the first polls, before `polledPublish`.
let pollAnswers: Answer[];
// The answer to the create call of a publish, when it is not a new publish.
let createAnswer: Answer | undefined;
// The answer to the session check of `redocly login` credentials; `reset` closes the connection.
let sessionAnswer: 'valid' | 'expired' | 'reset';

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
  if (method === 'GET' && PROJECTS[path]) {
    return {
      status: 200,
      body: {
        projectId: PROJECTS[path].id,
        projectSlug: PROJECTS[path].slug,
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
  if (method === 'POST' && [PUBLISHES_PATH, API_PUBLISHES_PATH].includes(path)) {
    return createAnswer ?? { status: 201, body: publish() };
  }
  if (method === 'GET' && path === PUBLISH_PATH) {
    return pollAnswers.shift() ?? { status: 200, body: polledPublish };
  }
  if (method === 'POST' && path === '/api/device-authorize') {
    return {
      status: 200,
      body: {
        device_code: 'device-code',
        user_code: 'CAFE-CODE',
        verification_uri: 'redocly-test:device',
        verification_uri_complete: 'redocly-test:device?user_code=CAFE-CODE',
        interval: 0,
        expires_in: 30,
      },
    };
  }
  if (method === 'POST' && path === '/api/device-token') {
    return {
      status: 200,
      body: { access_token: 'session-token', refresh_token: 'refresh-token', expires_in: 3600 },
    };
  }
  if (method === 'GET' && path === '/api/session') {
    return sessionAnswer === 'valid'
      ? { status: 200, body: { user: { id: 'usr_cafe' } } }
      : { status: 401, body: { title: 'Unauthorized' } };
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
      userAgent: request.headers['user-agent'],
      contentType: request.headers['content-type'],
      body: Buffer.concat(chunks),
    });

    const path = new URL(url, platformUrl).pathname;
    if (path === '/api/session' && sessionAnswer === 'reset') {
      request.socket.destroy();
      return;
    }
    const { status, body } = answer(method, path);
    response.writeHead(status, { 'content-type': 'application/json' });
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
  createAnswer = undefined;
  sessionAnswer = 'valid';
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

// The content of `.redocly/project.json`, as the CLI writes it.
function linkFile(fields: Record<string, unknown> = {}) {
  return `${JSON.stringify(
    { residency: platformUrl, organizationId: ORGANIZATION_ID, projectId: PROJECT_ID, ...fields },
    null,
    2
  )}\n`;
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

// Stores the session of `redocly login` in the test home folder.
async function logIn() {
  const output = await runCli(['login', '--residency', platformUrl], {
    REDOCLY_AUTHORIZATION: '',
    REDOCLY_TELEMETRY: 'off',
  });
  expect(output).toContain('Logged in');
  requests = [];
}

// The JSON object that `--format json` prints on stdout.
function jsonOf(output: string) {
  return JSON.parse(output.slice(0, output.indexOf('\n')));
}

// The paths of the create calls.
function publishedTo() {
  return requests
    .filter(({ method }) => method === 'POST')
    .map(({ url }) => new URL(url, platformUrl).pathname);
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

  test('uploads a folder without the files of the .gitignore files, .git/info/exclude and the files that are never published', async () => {
    execFileSync('git', ['init', '-q', workspace]);
    writeFiles(workspace, {
      '.git/info/exclude': 'notes.md\n',
      '.gitignore': '*.log\n',
      'docs/.gitignore': 'drafts/\n!.env\n',
      'docs/index.md': '# Cafe\n',
      'docs/notes.md': '',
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

  test('with --wait, keeps polling after a 503', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    pollAnswers = [{ status: 503, body: { title: 'Service Unavailable' } }];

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

  test('asks a person to log in when the session expired', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    await logIn();
    sessionAnswer = 'expired';

    const output = await runCli(
      ['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'],
      { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' }
    );

    expect(output).toMatchSnapshot();
  });

  test('does not ask a person to log in when the session cannot be checked', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    await logIn();
    sessionAnswer = 'reset';

    const output = await runCli(
      ['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'],
      { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' }
    );

    expect(output).toMatchSnapshot();
    expect(requests.map(({ url }) => url)).not.toContain(STATUS_PATH);
  });

  test('refuses a --project value that is not <organization>/<project>', async () => {
    const output = await runCli(['project', 'publish', '--project', 'docs', '--prod']);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });
});

describe('the project link', () => {
  const CONFIG_LINK = outdent`
    platform:
      organizationId: ${ORGANIZATION_ID}
      projectId: ${API_PROJECT_ID}
  `;
  const API_DESCRIPTION = 'openapi: 3.1.0\ninfo:\n  title: Cafe\n  version: 1.0.0\npaths: {}\n';

  test('publishes to the project of .redocly/project.json before the one of redocly.yaml', async () => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      '.redocly/project.json': linkFile(),
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(jsonOf(output)).toMatchObject({
      ok: true,
      project: { id: PROJECT_ID, linkedBy: 'project.json' },
    });
    expect(jsonOf(output)).not.toHaveProperty('linkWritten');
    expect(jsonOf(output).skipped).toEqual({ count: 0, files: [] });
    expect(output).not.toContain('Skipped');
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET /api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`,
      `POST ${PUBLISHES_PATH}?target=production`,
    ]);
  });

  test('publishes to the project of platform.organizationId and platform.projectId in redocly.yaml', async () => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(jsonOf(output)).toMatchObject({
      ok: true,
      project: { id: API_PROJECT_ID, linkedBy: 'redocly.yaml' },
    });
    expect(publishedTo()).toEqual([API_PUBLISHES_PATH]);
    expect(existsSync(join(workspace, '.redocly'))).toBe(false);
  });

  test.each([
    ['.redocly/project.json', () => linkFile({ projectId: API_PROJECT_ID })],
    ['redocly.yaml', () => `residency: ${platformUrl}\n${CONFIG_LINK}\n`],
  ])('publishes to the project of --project and keeps the link in %s', async (file, getLink) => {
    const link = getLink();
    writeFiles(workspace, { [file]: link, 'index.md': '# Cafe\n' });

    const output = await runCli([
      'project',
      'publish',
      '--project',
      'acme/docs',
      '--prod',
      '--format',
      'json',
    ]);

    expect(jsonOf(output)).toMatchObject({
      ok: true,
      project: { id: PROJECT_ID, linkedBy: 'flag' },
      linkWritten: false,
    });
    expect(publishedTo()).toEqual([PUBLISHES_PATH]);
    expect(readFileSync(join(workspace, file), 'utf8')).toBe(link);
  });

  test('uses a link only for its own input', async () => {
    writeFiles(workspace, {
      'redocly.yaml': outdent`
        residency: ${platformUrl}
        platform:
          organizationId: ${ORGANIZATION_ID}
          projectId: ${PROJECT_ID}
      `,
      '.redocly/project.json': linkFile({ projectId: API_PROJECT_ID, input: 'openapi.yaml' }),
      'openapi.yaml': API_DESCRIPTION,
      'orders.yaml': API_DESCRIPTION,
    });

    await runCli(['project', 'publish', 'openapi.yaml', '--prod']);
    await runCli(['project', 'publish', '--prod']);
    const output = await runCli([
      'project',
      'publish',
      'orders.yaml',
      '--prod',
      '--format',
      'json',
    ]);

    expect(publishedTo()).toEqual([API_PUBLISHES_PATH, PUBLISHES_PATH]);
    expect(jsonOf(output).error.code).toBe('PROJECT_REQUIRED');
  });

  test.each([
    ['.redocly/project.json with an organization slug', () => linkFile({ organizationId: 'acme' })],
    ['.redocly/project.json that is not JSON', () => '{'],
  ])('refuses %s, also when redocly.yaml has a link', async (_name, getLink) => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      '.redocly/project.json': getLink(),
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(jsonOf(output)).toMatchSnapshot();
    expect(output).toMatch(/Exit code: 1$/);
    expect(requests).toEqual([]);
  });

  test('refuses a redocly.yaml with only one of the two keys', async () => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\nplatform:\n  projectId: ${PROJECT_ID}\n`,
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(jsonOf(output)).toMatchSnapshot();
    expect(output).toMatch(/Exit code: 1$/);
    expect(requests).toEqual([]);
  });

  test('refuses a link of another residency before it sends the credentials', async () => {
    writeFiles(workspace, {
      '.redocly/project.json': linkFile({ residency: 'https://app.cloud.eu.redocly.com' }),
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('needs --project with an API key and no link', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('links the folder after a publish with --project and prints the keys for redocly.yaml', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    const output = await runCli([
      'project',
      'publish',
      '--project',
      'acme/docs',
      '--prod',
      '--format',
      'json',
    ]);
    await runCli(['project', 'publish', '--prod']);

    expect(output).toMatchSnapshot();
    expect(readFileSync(join(workspace, '.redocly/project.json'), 'utf8')).toBe(linkFile());
    expect(publishedTo()).toEqual([PUBLISHES_PATH, PUBLISHES_PATH]);
  });

  test('links a single API file and does not replace the link of another file', async () => {
    writeFiles(workspace, {
      'apis/openapi.yaml': API_DESCRIPTION,
      'apis/orders.yaml': API_DESCRIPTION,
    });

    await runCli([
      'project',
      'publish',
      'apis/openapi.yaml',
      '--project',
      'acme/cafe-api',
      '--prod',
    ]);
    const output = await runCli([
      'project',
      'publish',
      'apis/orders.yaml',
      '--project',
      'acme/docs',
      '--prod',
      '--format',
      'json',
    ]);

    expect(output).toMatchSnapshot();
    expect(readFileSync(join(workspace, 'apis/.redocly/project.json'), 'utf8')).toBe(
      linkFile({ projectId: API_PROJECT_ID, input: 'openapi.yaml' })
    );
  });

  test('says how to publish to another project when the linked project refuses the publish', async () => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });
    createAnswer = {
      status: 403,
      body: { title: 'Forbidden', detail: 'You cannot publish to production in this project.' },
    };

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(output).toMatchSnapshot();
  });

  test('gives PROJECT_NOT_FOUND for a linked project that was deleted', async () => {
    writeFiles(workspace, {
      '.redocly/project.json': linkFile({ projectId: 'prj_01hh1t9sa6gwfv5naz04gr7ehp' }),
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(output).toMatchSnapshot();
  });

  test('project status reports where the link comes from', async () => {
    writeFiles(workspace, { 'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n` });

    const output = await runCli(['project', 'status', '--format', 'json']);

    expect(jsonOf(output)).toMatchObject({
      ok: true,
      project: { id: API_PROJECT_ID, linkedBy: 'redocly.yaml' },
    });
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET /api/orgs/${ORGANIZATION_ID}/projects/${API_PROJECT_ID}/status`,
    ]);
  });

  test.each([
    ['an invalid link', () => linkFile({ projectId: 'docs' })],
    [
      'a link of another residency',
      () => linkFile({ residency: 'https://app.cloud.eu.redocly.com' }),
    ],
  ])('project status refuses %s', async (_name, getLink) => {
    writeFiles(workspace, { '.redocly/project.json': getLink() });

    const output = await runCli(['project', 'status', '--format', 'json']);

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

  test('fails, and does not report a logout, when the session cannot be checked', async () => {
    await logIn();
    sessionAnswer = 'reset';

    const output = await runCli(
      ['project', 'status', '--project', 'acme/docs', '--format', 'json'],
      { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' }
    );

    expect(output).toMatchSnapshot();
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
