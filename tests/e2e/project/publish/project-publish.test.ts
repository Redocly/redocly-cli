import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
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
const ACME = { id: ORGANIZATION_ID, slug: 'acme', name: 'Acme' };
const BETA = { id: 'org_01h1s5z6vf2mm1mz3hevnn9va8', slug: 'beta', name: 'Beta' };
const BETA_PROJECTS_PATH = `/api/orgs/${BETA.id}/projects`;
const BETA_PUBLISHES_PATH = `${BETA_PROJECTS_PATH}/${PROJECT_ID}/publishes`;
// The projects that the test server knows, by the path of their status.
const PROJECTS: Record<string, { id: string; slug: string; organization?: typeof ACME }> = {
  [STATUS_PATH]: { id: PROJECT_ID, slug: 'docs' },
  [`/api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`]: { id: PROJECT_ID, slug: 'docs' },
  [`/api/orgs/acme/projects/cafe-api/status`]: { id: API_PROJECT_ID, slug: 'cafe-api' },
  [`/api/orgs/${ORGANIZATION_ID}/projects/${API_PROJECT_ID}/status`]: {
    id: API_PROJECT_ID,
    slug: 'cafe-api',
  },
  [`${BETA_PROJECTS_PATH}/${PROJECT_ID}/status`]: {
    id: PROJECT_ID,
    slug: 'docs',
    organization: BETA,
  },
};
const API_KEY = 'sk_test-api-key';
const TEMPORARY_PROJECTS_PATH = '/api/temporary-projects';
const TEMPORARY_ORGANIZATION = {
  id: 'org_01jf2captefvs9bpg3v6twqqj9',
  slug: 'tmp-k7x2m9qd4p8z',
  name: 'docs',
};
const EXPIRES_AT = '2027-01-05T12:00:00.000Z';
const OIDC_API_KEY = 'sk_oidc.a.b';
const ORGANIZATIONS_PATH = '/api/orgs';
const ORGANIZATION_PROJECTS_PATH = `/api/orgs/${ORGANIZATION_ID}/projects`;
const CAFE_API = { id: API_PROJECT_ID, slug: 'cafe-api', name: 'Cafe API' };

type RecordedRequest = {
  method: string;
  url: string;
  userAgent?: string;
  authorization?: string;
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
// The answer to the create call of a publish, when it is not a new publish.
let createAnswer: Answer | undefined;
// The answer to the session check of `redocly login` credentials; `reset` closes the connection.
let sessionAnswer: 'valid' | 'expired' | 'reset';
// The answer to the exchange of the GitHub Actions OIDC token.
let exchangeAnswer: Answer;
let gitHubTokenAnswer: Answer;
// The organizations of the session, and their projects by the path of the project list.
let organizations: (typeof ACME)[];
let organizationProjects: Record<string, (typeof CAFE_API)[]>;
// The answer to `GET <BETA_PROJECTS_PATH>`, when it is not the project list.
let betaProjectsAnswer: Answer | undefined;
// The answer to the create call of a project, when it is not a new project.
let createProjectAnswer: Answer | undefined;
// The answer to the create call of a temporary project, when it is not a new project.
let createTemporaryAnswer: Answer | undefined;
// The number of temporary projects that the test server created.
let temporaryProjectCount: number;
// The answers to the requests with the key of a temporary project, by the number of the project.
let temporaryKeyAnswers: Record<number, Answer>;

// The temporary project that the test server creates as the `number`th one.
function temporaryProject(number: number) {
  return {
    projectId: `prj_01jf2captefvs9bpg3v6twqqj${number}`,
    slug: `docs-k7x2m9qd4p8${number}`,
    apiKey: `sk_tmp.tmp_01jf2captefvs9bpg3v6twqqj${number}.scoped-secret`,
    siteUrl: `https://docs-k7x2m9qd4p8${number}.redocly.page`,
    claimUrl: `https://app.cloud.redocly.com/claim/tmp_01jf2captefvs9bpg3v6twqqj${number}?secret=claim`,
  };
}

function answerTemporaryProject(method: string, path: string, number: number): Answer {
  if (temporaryKeyAnswers[number]) {
    return temporaryKeyAnswers[number];
  }
  const { projectId, slug, siteUrl } = temporaryProject(number);
  const projectPath = `/api/orgs/${TEMPORARY_ORGANIZATION.id}/projects/${projectId}`;
  if (method === 'GET' && path === `${projectPath}/status`) {
    return {
      status: 200,
      body: {
        projectId,
        projectSlug: slug,
        organizationId: TEMPORARY_ORGANIZATION.id,
        organizationSlug: TEMPORARY_ORGANIZATION.slug,
        gitConnected: false,
        canPublishProd: true,
        publishState: 'temporary',
        siteUrl,
        commitSha: COMMIT_SHA,
        buildUrl: BUILD_URL,
        expiresAt: EXPIRES_AT,
      },
    };
  }
  if (method === 'POST' && path === `${projectPath}/publishes`) {
    return createAnswer ?? { status: 201, body: publish({ siteUrl }) };
  }
  if (method === 'GET' && path === `${projectPath}/publishes/${PUBLISH_ID}`) {
    return { status: 200, body: { ...polledPublish, siteUrl } };
  }
  return { status: 403, body: { title: 'Forbidden' } };
}

function createTemporary(): Answer {
  if (createTemporaryAnswer) {
    return createTemporaryAnswer;
  }
  const { slug: _slug, ...created } = temporaryProject(++temporaryProjectCount);
  return {
    status: 201,
    body: {
      object: 'temporaryProject',
      organizationId: TEMPORARY_ORGANIZATION.id,
      ...created,
      expiresAt: EXPIRES_AT,
    },
  };
}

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

function answer(
  method: string,
  { pathname: path, searchParams }: URL,
  authorization: string | undefined
): Answer {
  const temporaryProjectNumber = authorization?.match(/(\d)\.scoped-secret$/)?.[1];
  if (temporaryProjectNumber) {
    return answerTemporaryProject(method, path, Number(temporaryProjectNumber));
  }
  if (method === 'POST' && path === TEMPORARY_PROJECTS_PATH) {
    return createTemporary();
  }
  if (method === 'GET' && PROJECTS[path]) {
    const { organization = ACME } = PROJECTS[path];
    return {
      status: 200,
      body: {
        projectId: PROJECTS[path].id,
        projectSlug: PROJECTS[path].slug,
        organizationId: organization.id,
        organizationSlug: organization.slug,
        gitConnected: false,
        canPublishProd: true,
        publishState: 'published',
        siteUrl: SITE_URL,
        commitSha: COMMIT_SHA,
        buildUrl: BUILD_URL,
      },
    };
  }
  if (
    method === 'POST' &&
    [PUBLISHES_PATH, API_PUBLISHES_PATH, BETA_PUBLISHES_PATH].includes(path)
  ) {
    return createAnswer ?? { status: 201, body: publish() };
  }
  if (method === 'GET' && path === PUBLISH_PATH) {
    return pollAnswers.shift() ?? { status: 200, body: polledPublish };
  }
  if (method === 'GET' && path === '/token') {
    return gitHubTokenAnswer;
  }
  if (method === 'POST' && path.endsWith('/oidc-credentials')) {
    return exchangeAnswer;
  }
  if (method === 'GET' && path === ORGANIZATIONS_PATH) {
    return { status: 200, body: { data: organizations } };
  }
  if (method === 'GET' && path === BETA_PROJECTS_PATH && betaProjectsAnswer) {
    return betaProjectsAnswer;
  }
  if (method === 'GET' && [ORGANIZATION_PROJECTS_PATH, BETA_PROJECTS_PATH].includes(path)) {
    const data = (organizationProjects[path] ?? []).slice(0, Number(searchParams.get('limit')));
    return { status: 200, body: { data } };
  }
  if (method === 'POST' && [ORGANIZATION_PROJECTS_PATH, BETA_PROJECTS_PATH].includes(path)) {
    return (
      createProjectAnswer ?? {
        status: 201,
        body: {
          id: PROJECT_ID,
          slug: 'docs',
          name: 'docs',
          uri: `${platformUrl}${path}/${PROJECT_ID}`,
        },
      }
    );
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
      authorization: request.headers.authorization,
      contentType: request.headers['content-type'],
      body: Buffer.concat(chunks),
    });

    const requestUrl = new URL(url, platformUrl);
    if (requestUrl.pathname === '/api/session' && sessionAnswer === 'reset') {
      request.socket.destroy();
      return;
    }
    const { status, body, headers } = answer(method, requestUrl, request.headers.authorization);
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
  createAnswer = undefined;
  sessionAnswer = 'valid';
  exchangeAnswer = { status: 201, body: { apiKey: OIDC_API_KEY } };
  gitHubTokenAnswer = { status: 200, body: { value: 'github-jwt' } };
  organizations = [ACME];
  organizationProjects = {};
  betaProjectsAnswer = undefined;
  createProjectAnswer = undefined;
  createTemporaryAnswer = undefined;
  temporaryProjectCount = 0;
  temporaryKeyAnswers = {};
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

const CLI = join(process.cwd(), 'packages/cli/lib/index.js');

function cliEnv() {
  return {
    HOME: home,
    USERPROFILE: home,
    REDOCLY_AUTHORIZATION: API_KEY,
    GITHUB_ACTIONS: '',
    ACTIONS_ID_TOKEN_REQUEST_URL: '',
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: '',
    CI: '',
    NO_PROXY: '',
    no_proxy: '',
  };
}

// The whole output and the exit code, with the port of the test server replaced.
async function runCli(args: string[], env: Record<string, string> = {}) {
  const output = await runCommandAsync('node', getParams(CLI, args), {
    testPath: workspace,
    env: { ...cliEnv(), ...env },
  });

  expect(output).not.toContain(API_KEY);
  expect(output).not.toContain('scoped-secret');
  expect(output).not.toContain(OIDC_API_KEY);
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

// The decompressed files of the create call.
async function uploadedFiles() {
  const create = requests.find(
    ({ method, url }) => method === 'POST' && url.includes('/publishes?')
  );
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

    expect(output).toMatchSnapshot();
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET /api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`,
      `POST ${PUBLISHES_PATH}?target=production`,
    ]);
  });

  test('reads platform.organizationId and platform.projectId of redocly.yaml, and --project does not replace them', async () => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      'index.md': '# Cafe\n',
    });

    expect(await runCli(['project', 'publish', '--prod', '--format', 'json'])).toMatchSnapshot();
    expect(await runCli(['project', 'status', '--format', 'json'])).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(
      await runCli([
        'project',
        'publish',
        '--project',
        'acme/cafe-api',
        '--prod',
        '--format',
        'json',
      ])
    ).toMatchSnapshot();
    expect(await runCli(['project', 'status'])).toMatchSnapshot();
    expect(await runCli(['project', 'status', '--project', 'acme/docs'])).toMatchSnapshot();
    expect(existsSync(join(workspace, '.redocly'))).toBe(false);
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

    expect(
      await runCli(['project', 'publish', 'openapi.yaml', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(await runCli(['project', 'publish', '--prod', '--format', 'json'])).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', 'orders.yaml', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
  });

  test('refuses an invalid link, also when redocly.yaml has a link, and names it with --project', async () => {
    writeFiles(workspace, {
      'redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      '.redocly/project.json': linkFile({ organizationId: 'acme' }),
      'index.md': '# Cafe\n',
    });

    const output = await runCli(['project', 'publish', '--prod', '--format', 'json']);

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
    expect(await runCli(['project', 'status', '--project', 'acme/docs'])).toMatchSnapshot();
  });

  test('refuses a link of another residency before it sends the credentials', async () => {
    writeFiles(workspace, {
      '.redocly/project.json': linkFile({ residency: 'https://app.cloud.eu.redocly.com' }),
      'index.md': '# Cafe\n',
      'eu/redocly.yaml': `residency: https://app.cloud.eu.redocly.com\n${CONFIG_LINK}\n`,
      'eu/index.md': '# Cafe\n',
    });

    expect(await runCli(['project', 'publish', '--prod', '--format', 'json'])).toMatchSnapshot();
    expect(await runCli(['project', 'status', '--format', 'json'])).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', 'eu', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(await runCli(['project', 'status', 'eu', '--format', 'json'])).toMatchSnapshot();
    expect(requests).toEqual([]);
    expect(
      await runCli(['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
  });

  test('reads the redocly.yaml link of the input folder, also from another folder', async () => {
    writeFiles(workspace, {
      'docs/redocly.yaml': `residency: ${platformUrl}\n${CONFIG_LINK}\n`,
      'docs/index.md': '# Cafe\n',
      'guides/redocly.yaml': 'theme: {}\n',
      'guides/index.md': '# Guides\n',
    });

    expect(
      await runCli(['project', 'publish', 'docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', 'guides', '--project', 'acme/docs', '--prod'])
    ).toMatchSnapshot();
  });

  test('takes the residency of a redocly.yaml link as the command does, also from scorecardClassic.fromProjectUrl', async () => {
    writeFiles(workspace, {
      'docs/redocly.yaml': outdent`
        scorecardClassic:
          fromProjectUrl: ${platformUrl}/org/acme/project/docs
        ${CONFIG_LINK}
      `,
      'docs/index.md': '# Cafe\n',
    });

    expect(
      await runCli(['project', 'publish', 'docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
  });

  test('links the folder after a publish with --project, and does not replace that link for an API file', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n', 'openapi.yaml': API_DESCRIPTION });

    expect(
      await runCli(['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(
      await runCli([
        'project',
        'publish',
        'openapi.yaml',
        '--project',
        'acme/cafe-api',
        '--prod',
        '--format',
        'json',
      ])
    ).toMatchSnapshot();
    expect(
      await runCli(['project', 'status', 'openapi.yaml', '--project', 'acme/cafe-api'])
    ).toMatchSnapshot();
    expect(await runCli(['project', 'publish', '--prod', '--format', 'json'])).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', '--project', 'acme/docs', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(readFileSync(join(workspace, '.redocly/project.json'), 'utf8')).toBe(linkFile());
  });

  test('links an API file, and names the input and the link file in the hints', async () => {
    writeFiles(workspace, { 'apis/openapi.yaml': API_DESCRIPTION });
    polledPublish = publish({ status: 'superseded' });

    await runCli(['project', 'publish', 'apis/openapi.yaml', '--project', 'acme/docs', '--prod']);
    const superseded = await runCli([
      'project',
      'publish',
      'apis/openapi.yaml',
      '--prod',
      '--wait',
    ]);
    createAnswer = {
      status: 403,
      body: { title: 'Forbidden', detail: 'You cannot publish to production in this project.' },
    };
    const refused = await runCli(['project', 'publish', 'apis/openapi.yaml', '--prod']);

    expect(readFileSync(join(workspace, 'apis/.redocly/project.json'), 'utf8')).toBe(
      linkFile({ input: 'openapi.yaml' })
    );
    expect(superseded).toMatchSnapshot();
    expect(refused).toMatchSnapshot();
  });
});

describe('the first publish', () => {
  const SESSION = { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' };
  const isProjectCreate = ({ method, url }: RecordedRequest) =>
    method === 'POST' && url === ORGANIZATION_PROJECTS_PATH;

  test('creates a project in an organization with no project, links the folder in place of a dangling symlink and publishes to it', async () => {
    writeFiles(workspace, { 'docs/index.md': '# Cafe\n' });
    mkdirSync(join(workspace, 'docs/.redocly'));
    symlinkSync(join(workspace, 'missing.json'), join(workspace, 'docs/.redocly/project.json'));
    await logIn();

    const output = await runCli(
      ['project', 'publish', 'docs', '--prod', '--format', 'json'],
      SESSION
    );

    expect(output).toMatchSnapshot();
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'GET /api/session',
      `GET ${ORGANIZATIONS_PATH}?limit=100`,
      `GET ${ORGANIZATION_PROJECTS_PATH}?limit=50`,
      `POST ${ORGANIZATION_PROJECTS_PATH}`,
      `GET /api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`,
      `POST ${PUBLISHES_PATH}?target=production`,
    ]);
    expect(JSON.parse(String(requests.find(isProjectCreate)?.body))).toEqual({
      type: 'EMPTY',
      name: 'docs',
    });
    expect(readFileSync(join(workspace, 'docs/.redocly/project.json'), 'utf8')).toBe(linkFile());
  });

  test('keeps the link of the created project when the publish fails, so the next run creates no second project', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    await logIn();
    createAnswer = {
      status: 403,
      body: { title: 'Forbidden', detail: 'You cannot publish to production in this project.' },
    };

    const refused = await runCli(['project', 'publish', '--prod', '--format', 'json'], SESSION);
    createAnswer = undefined;
    const published = await runCli(['project', 'publish', '--prod', '--format', 'json'], SESSION);

    expect(refused).toMatchSnapshot();
    expect(published).toMatchSnapshot();
    expect(requests.filter(isProjectCreate)).toHaveLength(1);
  });

  test('with --new, creates a project named after the API title and replaces only the link of the same input or an invalid link, not the target of a symlink', async () => {
    writeFiles(workspace, {
      '.redocly/project.json': linkFile({ projectId: API_PROJECT_ID, input: 'openapi.yaml' }),
      'notes.txt': '{}\n',
      'docs/index.md': '# Cafe\n',
      'openapi.yaml': 'openapi: 3.1.0\ninfo:\n  title: Cafe\n  version: 1.0.0\npaths: {}\n',
      'orders.yaml': 'openapi: 3.1.0\ninfo:\n  title: Orders\n  version: 1.0.0\npaths: {}\n',
    });
    mkdirSync(join(workspace, 'docs/.redocly'));
    symlinkSync(join(workspace, 'notes.txt'), join(workspace, 'docs/.redocly/project.json'));
    organizationProjects = { [ORGANIZATION_PROJECTS_PATH]: [CAFE_API] };
    await logIn();

    const sameInput = await runCli(
      ['project', 'publish', 'openapi.yaml', '--new', '--prod', '--format', 'json'],
      SESSION
    );
    polledPublish = publish({ status: 'superseded' });
    const otherInput = await runCli(
      ['project', 'publish', 'orders.yaml', '--new', '--prod', '--wait', '--format', 'json'],
      SESSION
    );
    const invalidLink = await runCli(
      ['project', 'publish', 'docs', '--new', '--prod', '--format', 'json'],
      SESSION
    );

    expect(sameInput).toMatchSnapshot();
    expect(otherInput).toMatchSnapshot();
    expect(invalidLink).toMatchSnapshot();
    expect(requests.filter(isProjectCreate).map(({ body }) => JSON.parse(String(body)))).toEqual([
      { type: 'EMPTY', name: 'Cafe' },
      { type: 'EMPTY', name: 'Orders' },
      { type: 'EMPTY', name: 'docs' },
    ]);
    expect(readFileSync(join(workspace, '.redocly/project.json'), 'utf8')).toBe(
      linkFile({ input: 'openapi.yaml' })
    );
    expect(readFileSync(join(workspace, 'docs/.redocly/project.json'), 'utf8')).toBe(linkFile());
    expect(readFileSync(join(workspace, 'notes.txt'), 'utf8')).toBe('{}\n');
  });

  test('refuses --new with --project, and with an API key', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    expect(
      await runCli([
        'project',
        'publish',
        '--new',
        '--project',
        'acme/docs',
        '--prod',
        '--format',
        'json',
      ])
    ).toMatchSnapshot();
    expect(
      await runCli(['project', 'publish', '--new', '--prod', '--format', 'json'])
    ).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('says what to do when the platform refuses to create the project', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });
    organizationProjects = { [ORGANIZATION_PROJECTS_PATH]: [CAFE_API] };
    await logIn();

    createProjectAnswer = {
      status: 403,
      body: {
        title: 'The organization has reached its project limit',
        detail: 'The organization has reached its project limit',
        code: 'PROJECT_LIMIT_REACHED',
      },
    };
    const limitReached = await runCli(
      ['project', 'publish', '--new', '--prod', '--format', 'json'],
      SESSION
    );
    createProjectAnswer = {
      status: 400,
      body: {
        title: 'Organization has no active subscription',
        detail:
          'The organization has no active subscription. Choose a plan at https://app.cloud.redocly.com/org/acme/billing',
        code: 'PLAN_REQUIRED',
      },
    };
    const planRequired = await runCli(
      ['project', 'publish', '--new', '--prod', '--format', 'json'],
      SESSION
    );

    expect(limitReached).toMatchSnapshot();
    expect(planRequired).toMatchSnapshot();
    expect(existsSync(join(workspace, '.redocly'))).toBe(false);
  });
});

describe('the choice of a project', () => {
  const SESSION = { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' };
  const PUBLISH = ['project', 'publish', '--prod'];
  const GUIDES = { id: 'prj_01hh1t9sa6gwfv5naz04gr7ehp', slug: 'guides', name: 'Guides' };
  // A preload marks the piped stdin and stdout as a terminal.
  const TERMINAL = 'data:text/javascript,process.stdin.isTTY=process.stdout.isTTY=true';
  const CTRL_C = '\x03';
  const writes = () => requests.filter(({ method }) => method === 'POST').map(({ url }) => url);

  // Runs the command as in a terminal and gives the next answer at each prompt. A terminal does not
  // keep the process alive after the last prompt, but an open pipe does, so the last answer ends it.
  async function runInTerminal(
    args: string[],
    answers: string[],
    env: Record<string, string> = {}
  ) {
    const child = spawn('node', ['--import', TERMINAL, CLI, ...args], {
      cwd: workspace,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        NO_COLOR: 'TRUE',
        FORCE_COLOR: '0',
        ...cliEnv(),
        ...SESSION,
        ...env,
      },
    });
    let stdout = '';
    let stderr = '';
    let prompts = 0;
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.split('Type a number').length > prompts + 1) {
        const answer = answers[prompts++];
        if (prompts === answers.length) {
          child.stdin.end(answer);
        } else {
          child.stdin.write(answer);
        }
      }
    });
    const [status] = await once(child, 'close');

    return `${stripVTControlCharacters(stdout)}\n${stderr}\nExit code: ${status}`;
  }

  beforeEach(async () => {
    writeFiles(workspace, { 'docs/index.md': '# Cafe\n' });
    organizationProjects = {
      [ORGANIZATION_PROJECTS_PATH]: [CAFE_API],
      [BETA_PROJECTS_PATH]: [GUIDES],
    };
    await logIn();
  });

  test('outside a terminal, gives the organizations and the projects and creates nothing', async () => {
    const oneOrganization = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);
    organizations = [ACME, BETA];
    const severalOrganizations = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);
    const stylish = await runCli([...PUBLISH, 'docs'], SESSION);

    expect(oneOrganization).toMatchSnapshot();
    expect(severalOrganizations).toMatchSnapshot();
    expect(stylish).toMatchSnapshot();
    expect(writes()).toEqual([]);
  });

  test('outside a terminal, asks for the organization with --new, also when a project list fails', async () => {
    organizations = [ACME, BETA];
    betaProjectsAnswer = { status: 503, body: { title: 'Service Unavailable' } };

    expect(
      await runCli([...PUBLISH, 'docs', '--new', '--format', 'json'], SESSION)
    ).toMatchSnapshot();
    expect(writes()).toEqual([]);
  });

  test('lists the 50 newest projects of all organizations', async () => {
    const projects = Array.from({ length: 120 }, (_, index) => ({
      id: `prj_01hh1t9sa6gwfv5naz04gr${900 - index}`,
      slug: `project-${index}`,
      name: `Project ${index}`,
    }));
    organizations = [ACME, BETA];
    organizationProjects = {
      [ORGANIZATION_PROJECTS_PATH]: projects.filter((_, index) => index % 2 === 0),
      [BETA_PROJECTS_PATH]: projects.filter((_, index) => index % 2 === 1),
    };

    const output = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);
    const prompt = await runInTerminal([...PUBLISH, 'docs'], [CTRL_C]);

    expect(prompt).toContain(
      'Which project do you want to publish to? This list has the 50 newest projects. To publish to an older one, run again with `--project <organization>/<project>`.\n'
    );
    expect(JSON.parse(output.split('\n')[0]).projects).toEqual(
      projects.slice(0, 50).map(({ slug, name }, index) => ({
        project: `${index % 2 === 0 ? 'acme' : 'beta'}/${slug}`,
        name,
      }))
    );
  });

  test('skips one of several organizations that refuses its project list, and stops at any other error', async () => {
    organizations = [ACME, BETA];
    betaProjectsAnswer = {
      status: 403,
      body: {
        title: 'Forbidden',
        detail: 'Sign in again with a method this organization allows.',
      },
    };
    const refused = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);
    organizations = [BETA];
    const onlyOrganization = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);
    betaProjectsAnswer = { status: 503, body: { title: 'Service Unavailable' } };
    const unavailable = await runCli([...PUBLISH, 'docs', '--format', 'json'], SESSION);

    expect(refused).toMatchSnapshot();
    expect(onlyOrganization).toMatchSnapshot();
    expect(unavailable).toMatchSnapshot();
    expect(writes()).toEqual([]);
  });

  test('says that a login has no organization', async () => {
    organizations = [];

    expect(await runCli([...PUBLISH, 'docs'], SESSION)).toMatchSnapshot();
  });

  test('takes --org only with --new, and only an organization of the login', async () => {
    organizations = [ACME, BETA];

    const withoutNew = await runCli([...PUBLISH, 'docs', '--org', 'beta'], SESSION);
    const unknown = await runCli([...PUBLISH, 'docs', '--new', '--org', 'gamma'], SESSION);

    expect(withoutNew).toMatchSnapshot();
    expect(unknown).toMatchSnapshot();
    expect(writes()).toEqual([]);

    const created = await runCli(
      [...PUBLISH, 'docs', '--new', '--org', 'beta', '--format', 'json'],
      SESSION
    );

    expect(created).toMatchSnapshot();
    expect(writes()).toEqual([BETA_PROJECTS_PATH, `${BETA_PUBLISHES_PATH}?target=production`]);
  });

  test('in a terminal, publishes to the picked project and links the folder to it', async () => {
    const output = await runInTerminal([...PUBLISH, 'docs'], ['3\r', '2\r']);

    expect(output).toMatchSnapshot();
    expect(writes()).toEqual([`${API_PUBLISHES_PATH}?target=production`]);
    expect(readFileSync(join(workspace, 'docs/.redocly/project.json'), 'utf8')).toBe(
      linkFile({ projectId: API_PROJECT_ID })
    );
  });

  test('in a terminal, asks for the organization of a new project, with --new also when a project list fails', async () => {
    organizations = [ACME, BETA];

    const picked = await runInTerminal([...PUBLISH, 'docs'], ['1\r', '2\r']);
    betaProjectsAnswer = { status: 503, body: { title: 'Service Unavailable' } };
    const withNew = await runInTerminal([...PUBLISH, 'docs', '--new'], ['2\r']);

    expect(picked).toMatchSnapshot();
    expect(withNew).toMatchSnapshot();
    expect(writes().filter((url) => url === BETA_PROJECTS_PATH)).toHaveLength(2);
  });

  test('in a terminal, creates nothing after Ctrl+C and does not ask with --format json', async () => {
    organizations = [ACME, BETA];

    const canceledProject = await runInTerminal([...PUBLISH, 'docs'], [CTRL_C]);
    const canceledOrganization = await runInTerminal([...PUBLISH, 'docs'], ['1\r', CTRL_C]);
    const json = await runInTerminal([...PUBLISH, 'docs', '--format', 'json'], [CTRL_C]);

    expect(canceledProject).toMatchSnapshot();
    expect(canceledOrganization).toMatchSnapshot();
    expect(json).toContain('"organizations":[');
    expect(writes()).toEqual([]);
    expect(existsSync(join(workspace, 'docs/.redocly'))).toBe(false);
  });

  test('in a terminal with CI set, does not ask', async () => {
    expect(await runInTerminal([...PUBLISH, 'docs'], [CTRL_C], { CI: 'true' })).toMatchSnapshot();
  });

  test('does not link the folder to a picked project that is connected to Git', async () => {
    createAnswer = {
      status: 409,
      body: {
        title: 'Conflict',
        detail: 'This project publishes from its Git repository.',
        code: 'GIT_CONNECTED',
      },
    };

    expect(await runInTerminal([...PUBLISH, 'docs'], ['2\r'])).toMatchSnapshot();
    expect(existsSync(join(workspace, 'docs/.redocly'))).toBe(false);
  });
});

describe('a publish with no account', () => {
  const LOGGED_OUT = { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' };
  const API_DESCRIPTION = 'openapi: 3.1.0\ninfo:\n  title: Cafe\n  version: 1.0.0\npaths: {}\n';
  const ASKS_FOR_LOGIN = {
    ok: false,
    error: { code: 'LOGIN_REQUIRED' },
    humanAction: { type: 'confirm', message: expect.stringContaining('redocly login') },
    exitCode: 1,
  };
  const CLAIMED = {
    status: 410,
    body: {
      title: 'Gone',
      code: 'PROJECT_CLAIMED',
      organizationId: ORGANIZATION_ID,
      projectId: API_PROJECT_ID,
    },
  };
  const TEMPORARY_PATH = `/api/orgs/${TEMPORARY_ORGANIZATION.id}/projects`;
  const sentRequests = () => requests.map(({ method, url }) => `${method} ${url}`);
  const createdNames = () =>
    requests
      .filter(({ url }) => url === TEMPORARY_PROJECTS_PATH)
      .map(({ body }) => JSON.parse(String(body)));

  // The JSON object on stdout and the exit code.
  async function runJson(args: string[], env: Record<string, string> = {}) {
    const output = await runCli([...args, '--format', 'json'], { ...LOGGED_OUT, ...env });
    const [stdout] = output.split('\n');
    return { ...JSON.parse(stdout), exitCode: Number(output.match(/Exit code: (\d)$/)?.[1]) };
  }

  beforeEach(() => {
    writeFiles(workspace, { 'docs/index.md': '# Cafe\n' });
  });

  test('creates a temporary project for a folder and publishes to it with its key', async () => {
    const { projectId, slug, apiKey, siteUrl, claimUrl } = temporaryProject(1);

    const result = await runJson(['project', 'publish', 'docs', '--wait']);

    expect(result).toEqual({
      ok: true,
      publishId: PUBLISH_ID,
      target: 'production',
      publishState: 'temporary',
      siteUrl,
      commitSha: COMMIT_SHA,
      hasChanges: true,
      buildUrl: BUILD_URL,
      project: {
        id: projectId,
        slug,
        organizationId: TEMPORARY_ORGANIZATION.id,
        organizationSlug: TEMPORARY_ORGANIZATION.slug,
        residency: 'http://127.0.0.1:<port>',
        link: { kind: 'temporary' },
        gitConnected: false,
      },
      projectCreated: true,
      claimUrl,
      expiresAt: EXPIRES_AT,
      skipped: { count: 0, files: [] },
      exitCode: 0,
    });
    expect(sentRequests()).toEqual([
      `POST ${TEMPORARY_PROJECTS_PATH}`,
      `GET ${TEMPORARY_PATH}/${projectId}/status`,
      `POST ${TEMPORARY_PATH}/${projectId}/publishes?target=production`,
      `GET ${TEMPORARY_PATH}/${projectId}/publishes/${PUBLISH_ID}`,
    ]);
    expect(requests.map(({ authorization }) => authorization)).toEqual([
      undefined,
      `Bearer ${apiKey}`,
      `Bearer ${apiKey}`,
      `Bearer ${apiKey}`,
    ]);
    expect(createdNames()).toEqual([{ name: 'docs' }]);
    expect(await uploadedFiles()).toEqual({ 'index.md': '# Cafe\n' });
    expect(readdirSync(join(workspace, 'docs'))).toEqual(['index.md']);
  });

  test('prints the address, the claim link and the time of the expiry', async () => {
    const publishArgs = ['project', 'publish', 'docs'];
    const started = await runCli(publishArgs, LOGGED_OUT);
    const finished = await runCli([...publishArgs, '--wait'], LOGGED_OUT);
    temporaryKeyAnswers[1] = { status: 401, body: { title: 'Unauthorized' } };
    const replaced = await runCli(publishArgs, LOGGED_OUT);

    expect(started).toMatchSnapshot();
    expect(finished).toMatchSnapshot();
    expect(replaced).toMatchSnapshot();
  });

  test('publishes an API file, named after the file, to its own temporary project', async () => {
    writeFiles(workspace, { 'docs/cafe-api.yaml': API_DESCRIPTION });

    const folder = await runJson(['project', 'publish', 'docs']);
    const file = await runJson(['project', 'publish', 'docs/cafe-api.yaml']);

    expect(folder).toMatchObject({
      publishState: 'building',
      claimUrl: temporaryProject(1).claimUrl,
    });
    expect(file).toMatchObject({
      ok: true,
      publishState: 'building',
      siteUrl: temporaryProject(2).siteUrl,
      claimUrl: temporaryProject(2).claimUrl,
      expiresAt: EXPIRES_AT,
      exitCode: 0,
    });
    expect(createdNames()).toEqual([{ name: 'docs' }, { name: 'cafe-api' }]);
  });

  test('cuts the name of the project to 40 characters', async () => {
    writeFiles(workspace, { [`${'a'.repeat(50)}/index.md`]: '# Cafe\n' });

    await runJson(['project', 'publish', 'a'.repeat(50)]);

    expect(createdNames()).toEqual([{ name: 'a'.repeat(40) }]);
  });

  test('publishes again to the project of the same path, and creates one for a renamed folder', async () => {
    await runJson(['project', 'publish', 'docs']);
    symlinkSync(join(workspace, 'docs'), join(workspace, 'docs-link'));

    const again = await runJson(['project', 'publish', 'docs-link']);
    renameSync(join(workspace, 'docs'), join(workspace, 'guides'));
    const renamed = await runJson(['project', 'publish', 'guides']);

    expect(again).toMatchObject({ ok: true, project: { id: temporaryProject(1).projectId } });
    expect(again).not.toHaveProperty('projectCreated');
    expect(renamed).toMatchObject({
      ok: true,
      projectCreated: true,
      project: { id: temporaryProject(2).projectId },
    });
    expect(renamed).not.toHaveProperty('replacedExpiredProject');
    expect(createdNames()).toEqual([{ name: 'docs' }, { name: 'guides' }]);
  });

  test('stores the key in the home folder, where only the user can read it', async () => {
    await runJson(['project', 'publish', 'docs']);

    const folder = join(home, '.redocly/temporary-projects');
    const [file] = readdirSync(folder);
    expect(JSON.parse(readFileSync(join(folder, file), 'utf8'))).toEqual({
      organizationId: TEMPORARY_ORGANIZATION.id,
      projectId: temporaryProject(1).projectId,
      apiKey: temporaryProject(1).apiKey,
      claimUrl: temporaryProject(1).claimUrl,
      expiresAt: EXPIRES_AT,
    });
    expect(statSync(join(folder, file)).mode & 0o777).toBe(0o600);
    expect(readdirSync(workspace, { recursive: true }).sort()).toEqual([
      'docs',
      'docs/index.md',
      'redocly.yaml',
    ]);
  });

  test.each(['.redocly', '.redocly/temporary-projects'])(
    'refuses to publish the %s folder of the home folder',
    async (folder) => {
      await runJson(['project', 'publish', 'docs']);
      requests = [];

      expect(await runJson(['project', 'publish', join(home, folder)])).toMatchObject({
        ok: false,
        error: { code: 'NOT_A_DOCS_FOLDER' },
        exitCode: 1,
      });
      expect(requests).toEqual([]);
    }
  );

  test('publishes when the home folder cannot store the project, and says so', async () => {
    writeFiles(home, { '.redocly': '' });

    const output = await runCli(['project', 'publish', 'docs'], LOGGED_OUT);

    expect(output).toContain(temporaryProject(1).claimUrl);
    expect(output).toContain('The next publish creates another one.');
    expect(output).toMatch(/Exit code: 0$/);
  });

  test('creates no project for a folder with no file to publish', async () => {
    writeFiles(workspace, { 'empty/.env': 'TOKEN=secret\n' });

    expect(await runJson(['project', 'publish', 'empty'])).toMatchObject({
      ok: false,
      error: { code: 'NOTHING_TO_PUBLISH' },
      exitCode: 1,
    });
    expect(requests).toEqual([]);
  });

  test('asks for a login with a project link, --project, --new or --prod, and uploads nothing', async () => {
    writeFiles(workspace, {
      'linked/index.md': '# Cafe\n',
      'linked/.redocly/project.json': linkFile(),
    });

    const results = [
      await runJson(['project', 'publish', 'linked']),
      await runJson(['project', 'publish', 'docs', '--project', 'acme/docs']),
      await runJson(['project', 'publish', 'docs', '--new']),
      await runJson(['project', 'publish', 'docs', '--prod']),
      await runJson(['project', 'publish', 'docs', '--prod'], { CI: 'true' }),
    ];

    for (const result of results) {
      expect(result).toMatchObject(ASKS_FOR_LOGIN);
    }
    expect(requests).toEqual([]);
  });

  test('asks for a login when the stored login expired or is for another residency', async () => {
    await logIn();
    sessionAnswer = 'expired';
    const expired = await runJson(['project', 'publish', 'docs']);
    writeFiles(workspace, { 'redocly.yaml': 'residency: http://localhost:1\n' });
    const otherResidency = await runJson(['project', 'publish', 'docs']);

    expect(expired).toMatchObject(ASKS_FOR_LOGIN);
    expect(otherResidency).toMatchObject(ASKS_FOR_LOGIN);
    expect(createdNames()).toEqual([]);
  });

  test('does not publish when the stored login cannot be checked', async () => {
    await logIn();
    sessionAnswer = 'reset';

    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'SERVICE_UNAVAILABLE' },
      exitCode: 1,
    });
    expect(createdNames()).toEqual([]);
  });

  test('refuses to publish in CI', async () => {
    const result = await runJson(['project', 'publish', 'docs'], { CI: 'true' });

    expect(result).toEqual({
      ok: false,
      error: { code: 'ANONYMOUS_IN_CI', message: expect.stringContaining('REDOCLY_AUTHORIZATION') },
      exitCode: 1,
    });
    expect(requests).toEqual([]);
  });

  test.each([
    ['ANONYMOUS_BUDGET_EXCEEDED', { status: 429, body: { code: 'ANONYMOUS_BUDGET_EXCEEDED' } }],
    [
      'ANONYMOUS_CREATE_LIMIT',
      {
        status: 429,
        body: { code: 'ANONYMOUS_CREATE_LIMIT' },
        headers: { 'retry-after': '1800' },
      },
    ],
    ['a region with no temporary projects', { status: 404, body: { title: 'Not Found' } }],
  ])('asks for a login when the create answers %s', async (_name, refusal) => {
    createTemporaryAnswer = refusal;

    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject(ASKS_FOR_LOGIN);
    expect(sentRequests()).toEqual([`POST ${TEMPORARY_PROJECTS_PATH}`]);
  });

  test('says once how to log in and when to try again after a refused create', async () => {
    createTemporaryAnswer = { status: 429, body: { code: 'ANONYMOUS_BUDGET_EXCEEDED' } };
    const budget = await runCli(['project', 'publish', 'docs'], LOGGED_OUT);
    createTemporaryAnswer = {
      status: 429,
      body: {
        title: 'This network cannot create more temporary projects now',
        detail: 'Run `redocly login` and publish to a project of your organization.',
        code: 'ANONYMOUS_CREATE_LIMIT',
      },
      headers: { 'retry-after': '2880' },
    };
    const createLimit = await runCli(['project', 'publish', 'docs'], LOGGED_OUT);

    expect(budget).toMatchSnapshot();
    expect(createLimit).toMatchSnapshot();
    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      error: { code: 'LOGIN_REQUIRED', retryAfterSeconds: 2880 },
    });
  });

  test('keeps the code of a create that a rate limit with no code refuses', async () => {
    createTemporaryAnswer = {
      status: 429,
      body: { title: 'Too Many Requests' },
      headers: { 'retry-after': '60' },
    };

    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED', retryAfterSeconds: 60 },
      exitCode: 1,
    });
  });

  test('reports a refused publish with the claim link of the project', async () => {
    const { claimUrl, projectId } = temporaryProject(1);
    const project = { id: projectId, link: { kind: 'temporary' } };

    createAnswer = {
      status: 429,
      body: { title: 'Too Many Requests', code: 'PUBLISH_LIMIT' },
      headers: { 'retry-after': '1200' },
    };
    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'PUBLISH_LIMIT', retryAfterSeconds: 1200 },
      project,
      projectCreated: true,
      claimUrl,
      expiresAt: EXPIRES_AT,
      exitCode: 1,
    });
    expect(await runCli(['project', 'publish', 'docs'], LOGGED_OUT)).toContain(
      'You can try again in 20 minutes.'
    );

    createAnswer = {
      status: 413,
      body: { title: 'Content Too Large', code: 'UPLOAD_TOO_LARGE', reason: 'max-files' },
    };
    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'UPLOAD_TOO_LARGE' },
      project,
      claimUrl,
      exitCode: 1,
    });

    createAnswer = { status: 429, body: { code: 'ANONYMOUS_BUDGET_EXCEEDED' } };
    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ...ASKS_FOR_LOGIN,
      project,
      claimUrl,
    });
  });

  test('gives the build errors of a failed build', async () => {
    polledPublish = publish({
      status: 'failed',
      failure: { reason: 'build', message: 'The build failed with 1 error.' },
      buildErrorCount: 1,
      buildErrors: [{ file: 'index.md', line: 1, message: 'Broken.', code: 'BROKEN_LINK' }],
    });

    expect(await runJson(['project', 'publish', 'docs', '--wait'])).toMatchObject({
      ok: false,
      error: { code: 'BUILD_FAILED' },
      publishState: 'failed',
      buildErrorCount: 1,
      claimUrl: temporaryProject(1).claimUrl,
      exitCode: 1,
    });
  });

  test.each([
    ['failed', 'BUILD_FAILED'],
    ['superseded', 'PUBLISH_SUPERSEDED'],
  ])('reports a publish that is already %s as an error without --wait', async (status, code) => {
    createAnswer = { status: 200, body: publish({ status }) };

    expect(await runCli(['project', 'publish', 'docs'], LOGGED_OUT)).not.toContain('Published to');
    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code },
      exitCode: 1,
    });
  });

  test.each([
    ['410 PROJECT_EXPIRED', { status: 410, body: { title: 'Gone', code: 'PROJECT_EXPIRED' } }],
    ['401', { status: 401, body: { title: 'Unauthorized' } }],
  ])('creates a new project when the stored key answers %s', async (_name, refusal) => {
    await runJson(['project', 'publish', 'docs']);
    temporaryKeyAnswers[1] = refusal;

    const replaced = await runJson(['project', 'publish', 'docs']);
    const again = await runJson(['project', 'publish', 'docs']);

    expect(replaced).toMatchObject({
      ok: true,
      replacedExpiredProject: true,
      siteUrl: temporaryProject(2).siteUrl,
      claimUrl: temporaryProject(2).claimUrl,
      exitCode: 0,
    });
    expect(again).toMatchObject({ ok: true, siteUrl: temporaryProject(2).siteUrl });
    expect(again).not.toHaveProperty('replacedExpiredProject');
    expect(createdNames()).toHaveLength(2);
  });

  test('creates a new project when the stored one expires before the upload', async () => {
    await runJson(['project', 'publish', 'docs']);
    createAnswer = { status: 410, body: { title: 'Gone', code: 'PROJECT_EXPIRED' } };

    const result = await runJson(['project', 'publish', 'docs']);

    expect(createdNames()).toHaveLength(2);
    expect(result).toMatchObject({ ok: false, error: { code: 'SERVER_ERROR' }, exitCode: 1 });
  });

  test('asks for a login when someone claimed the project', async () => {
    await runJson(['project', 'publish', 'docs']);
    temporaryKeyAnswers[1] = CLAIMED;

    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'PROJECT_CLAIMED' },
      humanAction: { type: 'confirm', message: expect.stringContaining('redocly login') },
      exitCode: 1,
    });
    expect(createdNames()).toHaveLength(1);
  });

  describe('and then a login', () => {
    const isUpload = (request: string) => request.includes('/publishes?');

    beforeEach(async () => {
      await runJson(['project', 'publish', 'docs']);
      await logIn();
    });

    test.each([[['--prod']], [[]]])(
      'stops with the claim link of a live project, with the flags %j',
      async (flags) => {
        const { siteUrl, claimUrl } = temporaryProject(1);

        expect(await runJson(['project', 'publish', 'docs', ...flags])).toEqual({
          ok: false,
          error: { code: 'CLAIM_REQUIRED', message: expect.stringContaining(siteUrl) },
          humanAction: { type: 'open-url', message: expect.any(String), url: claimUrl },
          exitCode: 1,
        });
        expect(sentRequests().filter(isUpload)).toEqual([]);
      }
    );

    test('prints the claim link', async () => {
      expect(await runCli(['project', 'publish', 'docs', '--prod'], LOGGED_OUT)).toMatchSnapshot();
    });

    test('stops also with an API key', async () => {
      expect(
        await runJson(['project', 'publish', 'docs', '--prod'], { REDOCLY_AUTHORIZATION: API_KEY })
      ).toMatchObject({ error: { code: 'CLAIM_REQUIRED' }, exitCode: 1 });
    });

    test('does not check the project with --project or --new', async () => {
      const named = ['project', 'publish', 'docs', '--project', 'acme/docs', '--prod'];
      expect(await runJson(named)).toMatchObject({ ok: true, exitCode: 0 });
      rmSync(join(workspace, 'docs/.redocly'), { recursive: true });
      expect(await runJson(['project', 'publish', 'docs', '--new', '--prod'])).toMatchObject({
        ok: true,
        projectCreated: true,
        exitCode: 0,
      });
    });

    test('links the folder to the claimed project and publishes to it', async () => {
      temporaryKeyAnswers[1] = CLAIMED;

      const result = await runJson(['project', 'publish', 'docs', '--prod']);

      expect(result).toMatchObject({
        ok: true,
        publishState: 'building',
        siteUrl: SITE_URL,
        project: {
          id: API_PROJECT_ID,
          organizationId: ORGANIZATION_ID,
          link: { kind: 'project.json', path: 'docs/.redocly/project.json', written: true },
        },
        exitCode: 0,
      });
      expect(result).not.toHaveProperty('claimUrl');
      expect(readFileSync(join(workspace, 'docs/.redocly/project.json'), 'utf8')).toBe(
        linkFile({ projectId: API_PROJECT_ID })
      );
      expect(sentRequests().slice(-2)).toEqual([
        `GET /api/orgs/${ORGANIZATION_ID}/projects/${API_PROJECT_ID}/status`,
        `POST ${API_PUBLISHES_PATH}?target=production`,
      ]);
    });

    test('publishes to the claimed project only with --prod', async () => {
      temporaryKeyAnswers[1] = CLAIMED;

      expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
        ok: false,
        error: { code: 'PREVIEW_NOT_AVAILABLE' },
        exitCode: 1,
      });
      expect(sentRequests().filter(isUpload)).toEqual([]);
    });

    test.each([
      [403, 'NOT_ALLOWED'],
      [404, 'PROJECT_NOT_FOUND'],
    ])(
      'gives the %i of a login that cannot publish to the claimed project',
      async (status, code) => {
        temporaryKeyAnswers[1] = CLAIMED;
        createAnswer = { status, body: { title: 'Refused' } };

        expect(await runJson(['project', 'publish', 'docs', '--prod'])).toMatchObject({
          ok: false,
          error: { code },
          exitCode: 1,
        });
        expect(existsSync(join(workspace, 'docs/.redocly'))).toBe(false);
      }
    );

    test.each([
      ['410 PROJECT_EXPIRED', { status: 410, body: { title: 'Gone', code: 'PROJECT_EXPIRED' } }],
      ['401', { status: 401, body: { title: 'Unauthorized' } }],
    ])('publishes as usual when the stored key answers %s', async (_name, refusal) => {
      temporaryKeyAnswers[1] = refusal;

      const result = await runJson(['project', 'publish', 'docs', '--prod']);

      expect(result).toMatchObject({ ok: true, projectCreated: true, project: { id: PROJECT_ID } });
      expect(result).not.toHaveProperty('replacedExpiredProject');
    });

    test('stops when the stored project cannot be checked', async () => {
      temporaryKeyAnswers[1] = { status: 503, body: { title: 'Service Unavailable' } };

      expect(await runJson(['project', 'publish', 'docs', '--prod'])).toMatchObject({
        ok: false,
        error: { code: 'SERVICE_UNAVAILABLE' },
        exitCode: 1,
      });
      expect(sentRequests().filter(isUpload)).toEqual([]);
    });
  });

  test('publishes to production only with --prod when logged in', async () => {
    await logIn();

    expect(await runJson(['project', 'publish', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'PREVIEW_NOT_AVAILABLE' },
      exitCode: 1,
    });
  });

  test('project status reports the temporary project, logged out and logged in', async () => {
    const { projectId, slug, siteUrl, claimUrl } = temporaryProject(1);
    const status = ['project', 'status', 'docs'];
    expect(await runJson(status)).toMatchObject({ publishState: 'unpublished', project: null });
    await runJson(['project', 'publish', 'docs']);

    const loggedOut = await runJson(status);
    const stylish = await runCli(status, LOGGED_OUT);
    await logIn();
    const loggedIn = await runJson(status);

    const temporary = {
      ok: true,
      mode: 'folder',
      input: { path: 'docs', kind: 'folder' },
      project: {
        id: projectId,
        slug,
        organizationId: TEMPORARY_ORGANIZATION.id,
        organizationSlug: TEMPORARY_ORGANIZATION.slug,
        residency: 'http://127.0.0.1:<port>',
        link: { kind: 'temporary' },
        gitConnected: false,
      },
      canPublishProd: false,
      publishState: 'temporary',
      siteUrl,
      claimUrl,
      expiresAt: EXPIRES_AT,
      commitSha: COMMIT_SHA,
      buildUrl: BUILD_URL,
      exitCode: 0,
    };
    expect(loggedOut).toEqual({ ...temporary, login: { loggedIn: false } });
    expect(loggedIn).toEqual({
      ...temporary,
      login: { loggedIn: true, method: 'session', residency: 'http://127.0.0.1:<port>' },
    });
    expect(stylish).toMatchSnapshot();
  });

  test('project status reports no project after the expiry, and a claimed project as an error', async () => {
    await runJson(['project', 'publish', 'docs']);

    temporaryKeyAnswers[1] = { status: 410, body: { title: 'Gone', code: 'PROJECT_EXPIRED' } };
    expect(await runJson(['project', 'status', 'docs'])).toMatchObject({
      ok: true,
      project: null,
      publishState: 'unpublished',
      exitCode: 0,
    });
    expect(await runCli(['project', 'status', 'docs'], LOGGED_OUT)).toContain(
      'The temporary project of this input expired.'
    );
    temporaryKeyAnswers[1] = CLAIMED;
    expect(await runJson(['project', 'status', 'docs'])).toMatchObject({
      ok: false,
      error: { code: 'PROJECT_CLAIMED', message: expect.stringContaining('redocly login') },
      exitCode: 1,
    });
    await logIn();
    expect(await runJson(['project', 'status', 'docs'])).toMatchObject({
      error: { code: 'PROJECT_CLAIMED', message: expect.not.stringContaining('redocly login') },
    });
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

describe('in a GitHub Actions job with `id-token: write` and no API key', () => {
  const PUBLISH = ['project', 'publish', '--prod', '--format', 'json'];
  const STATUS = ['project', 'status', '--format', 'json'];
  const LINKED_EXCHANGE = `POST /api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/oidc-credentials`;
  const calls = () => requests.map(({ method, url }) => `${method} ${url.split('?')[0]}`);

  function runInJob(args: string[], env: Record<string, string> = {}) {
    return runCli(args, {
      REDOCLY_AUTHORIZATION: '',
      GITHUB_ACTIONS: 'true',
      ACTIONS_ID_TOKEN_REQUEST_URL: `${platformUrl}/token?api-version=2`,
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runner-token',
      ...env,
    });
  }

  test('publishes to the linked project with the key that the OIDC token is exchanged for', async () => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });

    const output = await runInJob([...PUBLISH, '--wait']);

    expect(output).toMatchSnapshot();
    expect(calls()).toEqual([
      'GET /token',
      LINKED_EXCHANGE,
      `GET /api/orgs/${ORGANIZATION_ID}/projects/${PROJECT_ID}/status`,
      `POST ${PUBLISHES_PATH}`,
      `GET ${PUBLISH_PATH}`,
    ]);
    expect(requests[1].userAgent).toMatch(/^redocly-cli\/\S+ project publish$/);
    expect(requests.slice(2).map(({ authorization }) => authorization)).toEqual(
      Array(3).fill(`Bearer ${OIDC_API_KEY}`)
    );
  });

  test('reads the status of the --project project with the exchanged key', async () => {
    const output = await runInJob([...STATUS, '--project', 'acme/docs']);

    expect(output).toMatchSnapshot();
    expect(calls()).toEqual([
      'GET /token',
      'POST /api/orgs/acme/projects/docs/oidc-credentials',
      `GET ${STATUS_PATH}`,
    ]);
    expect(requests[1].userAgent).toMatch(/^redocly-cli\/\S+ project status$/);
    expect(requests[2].authorization).toBe(`Bearer ${OIDC_API_KEY}`);
  });

  test('uses REDOCLY_AUTHORIZATION when it is set', async () => {
    await runInJob([...STATUS, '--project', 'acme/docs'], { REDOCLY_AUTHORIZATION: API_KEY });

    expect(calls()).toEqual([`GET ${STATUS_PATH}`]);
  });

  test.each([
    [
      'no trust matches the workflow',
      {
        status: 403,
        body: {
          title: 'No OIDC trust of this project matches the workflow',
          detail: 'The token has repository=acme/docs, ref=refs/heads/main.',
        },
      },
    ],
    [
      'the token is rejected',
      { status: 401, body: { title: 'The OIDC token was rejected', detail: 'It expired.' } },
    ],
  ])('reports why the exchange failed when %s', async (_reason, answerOfExchange) => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });
    exchangeAnswer = answerOfExchange;

    expect(await runInJob(PUBLISH)).toMatchSnapshot();
    expect(await runInJob(STATUS)).toMatchSnapshot();
    expect(calls()).toEqual(['GET /token', LINKED_EXCHANGE, 'GET /token', LINKED_EXCHANGE]);
  });

  test('does not blame REDOCLY_AUTHORIZATION when the exchanged key is refused', async () => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });
    pollAnswers = [{ status: 401, body: { title: 'Unauthorized' } }];

    expect(await runInJob([...PUBLISH, '--wait'])).toMatchSnapshot();
  });

  test.each([
    ['refuses with 404', { status: 404, body: {} }],
    ['refuses with 403', { status: 403, body: {} }],
    ['answers without a token', { status: 200, body: {} }],
  ])('reports SERVICE_UNAVAILABLE when GitHub %s', async (_reason, answerOfGitHub) => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });
    gitHubTokenAnswer = answerOfGitHub;

    expect(await runInJob(PUBLISH)).toMatchSnapshot();
    expect(calls()).toEqual(['GET /token']);
  });

  test('asks for the project when no link and no flag names it', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    expect(await runInJob(PUBLISH)).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test.each([
    ['with `id-token: write`', {}],
    [
      'without `id-token: write`',
      { ACTIONS_ID_TOKEN_REQUEST_URL: '', ACTIONS_ID_TOKEN_REQUEST_TOKEN: '' },
    ],
  ])('says that a job cannot create a project, %s', async (_reason, env) => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    expect(await runInJob([...PUBLISH, '--new'], env)).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test.each([
    ['with `id-token: write`', {}, 'PROJECT_REQUIRED'],
    [
      'without `id-token: write`',
      { ACTIONS_ID_TOKEN_REQUEST_URL: '', ACTIONS_ID_TOKEN_REQUEST_TOKEN: '' },
      'ANONYMOUS_IN_CI',
    ],
  ])('creates no temporary project, %s', async (_reason, env, code) => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    expect(await runInJob(['project', 'publish', '--format', 'json'], env)).toContain(
      `"code":"${code}"`
    );
    expect(requests).toEqual([]);
  });

  test('explains the OIDC sign-in when the job has no `id-token: write`', async () => {
    writeFiles(workspace, { '.redocly/project.json': linkFile(), 'index.md': '# Cafe\n' });

    expect(
      await runInJob(PUBLISH, {
        ACTIONS_ID_TOKEN_REQUEST_URL: '',
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: '',
      })
    ).toMatchSnapshot();
    expect(requests).toEqual([]);
  });

  test('fails when GitHub cannot be reached for the token', async () => {
    writeFiles(workspace, { 'index.md': '# Cafe\n' });

    const output = await runInJob([...PUBLISH, '--project', 'acme/docs'], {
      ACTIONS_ID_TOKEN_REQUEST_URL: 'http://127.0.0.1:1/token',
    });

    expect(output).toMatchSnapshot();
    expect(requests).toEqual([]);
  });
});
