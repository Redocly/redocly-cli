import { createAjv } from '@redocly/openapi-core';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { outdent } from 'outdent';

import { getParams, runCommandResultAsync } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ORGANIZATION = { id: 'org_01h1s5z6vf2mm1mz3hevnn9va7', slug: 'acme', name: 'Acme' };
const PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehm';
const PUBLISH_ID = 'pub_01jf2captefvs9bpg3v6twqqj9';
const COMMIT_SHA = 'f64ae8ea9dd7cf28822c471ea56b6d6765971305';
const SITE_URL = 'https://acme-docs.redocly.app';
const BUILD_URL = 'https://app.cloud.redocly.com/org/acme/project/docs/deployments/pb_1';
const PROJECT_PATH = `/api/orgs/${ORGANIZATION.id}/projects/${PROJECT_ID}`;
const PUBLISHES_PATH = `${PROJECT_PATH}/publishes`;
const PUBLISH_PATH = `${PUBLISHES_PATH}/${PUBLISH_ID}`;
const STATUS_PATH = `${PROJECT_PATH}/status`;
// The status route with slugs, which `--project acme/docs` resolves to IDs.
const SLUG_STATUS_PATH = '/api/orgs/acme/projects/docs/status';
const API_KEY = 'sk_test-api-key';
const CAFE_API = outdent`
  openapi: 3.1.0
  info:
    title: Cafe
    version: 1.0.0
`;

type RecordedRequest = {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
  receivedAt: number;
};
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'close';

let server: Server;
let port: number;
let platformUrl: string;
let home: string;
let workspace: string;
let requests: RecordedRequest[];
// Replies for `<method> <path>`, used in order; the last one repeats.
let replies: Map<string, Reply[]>;

const [validatePublishOutput, validateStatusOutput] = (() => {
  const ajv = createAjv('2020');
  const schema = JSON.parse(readFileSync(join(__dirname, 'cli.schema.json'), 'utf8'));
  ajv.addSchema(schema);
  return ['publishOutput', 'statusOutput'].map((output) =>
    ajv.compile({ $ref: `${schema.$id}#/$defs/${output}` })
  );
})();

function publish(fields: Record<string, unknown> = {}) {
  return {
    id: PUBLISH_ID,
    object: 'publish',
    uri: `${platformUrl}${PUBLISH_PATH}`,
    target: 'production',
    status: 'building',
    hasChanges: true,
    commitSha: COMMIT_SHA,
    siteUrl: SITE_URL,
    buildId: null,
    deploymentId: null,
    buildUrl: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    ...fields,
  };
}

function projectStatus(fields: Record<string, unknown> = {}) {
  return {
    object: 'projectStatus',
    uri: `${platformUrl}${STATUS_PATH}`,
    projectId: PROJECT_ID,
    projectSlug: 'docs',
    organizationId: ORGANIZATION.id,
    organizationSlug: 'acme',
    gitConnected: false,
    canPublishProd: true,
    publishState: 'published',
    siteUrl: SITE_URL,
    commitSha: COMMIT_SHA,
    buildId: 'pb_1',
    buildUrl: BUILD_URL,
    limits: { maxBytes: 524288000, maxFiles: null },
    ...fields,
  };
}

function defaultReply({ method, url, headers }: RecordedRequest): Reply {
  const { pathname, searchParams } = new URL(url, platformUrl);
  const route = `${method} ${pathname}`;

  if (route === 'GET /api/orgs') {
    return {
      status: 200,
      body: { object: 'list', page: { nextPage: null }, data: [ORGANIZATION] },
    };
  }
  if (/^GET \/api\/orgs\/[^/]+\/projects$/.test(route)) {
    const found = pathname.includes(ORGANIZATION.id) && searchParams.get('filter') === 'slug:docs';
    const project = {
      id: PROJECT_ID,
      slug: 'docs',
      name: 'Docs',
      uri: `${platformUrl}${PROJECT_PATH}`,
    };
    return {
      status: 200,
      body: { object: 'list', page: { nextPage: null }, data: found ? [project] : [] },
    };
  }
  if (route === `GET ${STATUS_PATH}` || route === `GET ${SLUG_STATUS_PATH}`) {
    return { status: 200, body: projectStatus() };
  }
  if (route === `POST ${PUBLISHES_PATH}`) {
    return { status: 201, body: publish() };
  }
  if (route === `GET ${PUBLISH_PATH}`) {
    return { status: 200, body: publish({ status: 'succeeded', buildUrl: BUILD_URL }) };
  }
  if (route === 'GET /api/session') {
    const signedIn = headers.cookie?.includes('accessToken=session-token');
    return signedIn ? { status: 200, body: { user: { id: 'usr_1' } } } : { status: 401, body: {} };
  }
  if (route === 'POST /api/device-authorize') {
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
  if (route === 'POST /api/device-token') {
    return {
      status: 200,
      body: { access_token: 'session-token', refresh_token: 'refresh-token', expires_in: 3600 },
    };
  }
  return { status: 404, body: { title: 'Not Found' } };
}

function reply(method: string, path: string, ...queue: Reply[]) {
  replies.set(`${method} ${path}`, queue);
}

beforeAll(async () => {
  server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    const recorded = {
      method: request.method ?? '',
      url: request.url ?? '',
      headers: request.headers,
      body: Buffer.concat(chunks),
      receivedAt: Date.now(),
    };
    requests.push(recorded);

    const queue = replies.get(`${recorded.method} ${new URL(recorded.url, platformUrl).pathname}`);
    const answer =
      (queue && queue.length > 1 ? queue.shift() : queue?.[0]) ?? defaultReply(recorded);
    if (answer === 'close') {
      request.socket.destroy();
      return;
    }
    response.writeHead(answer.status, { 'content-type': 'application/json', ...answer.headers });
    response.end(JSON.stringify(answer.body ?? {}));
  });
  // Refuses the tunnel that the telemetry asks a proxy for, so the tests send no usage data.
  server.on('connect', (_request, socket) => socket.destroy());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
  platformUrl = `http://127.0.0.1:${port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  requests = [];
  replies = new Map();
  home = realpathSync(mkdtempSync(join(tmpdir(), 'redocly-publish-home-')));
  workspace = realpathSync(mkdtempSync(join(tmpdir(), 'redocly-publish-')));
  writeFiles(workspace, { 'redocly.yaml': `residency: ${platformUrl}\n`, 'index.md': '# Cafe\n' });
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

function git(folder: string, args: string[]) {
  execFileSync('git', ['-C', folder, ...args], { stdio: 'ignore' });
}

// A PATH whose `git` is a shell script with `script` as its body, or that has no `git` without `script`.
function pathWithGit(script?: string) {
  const bin = join(home, 'bin');
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'node'));
  if (!script) return bin;

  writeFileSync(join(bin, 'git'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return `${bin}${delimiter}${process.env.PATH}`;
}

function requestsTo(method: string, path: string) {
  return requests.filter(
    (request) => request.method === method && new URL(request.url, platformUrl).pathname === path
  );
}

// The files of a create call, decompressed.
async function uploadedFiles(request: RecordedRequest) {
  const form = await new Request(platformUrl, {
    method: 'POST',
    headers: { 'content-type': String(request.headers['content-type']) },
    body: new Uint8Array(request.body),
  }).formData();
  const files: Record<string, string> = {};

  expect(form.get('filesContentEncoding')).toBe('br');
  for (const [name, value] of form) {
    const filePath = name.match(/^files\[(.*)\]$/)?.[1];
    if (filePath && value instanceof Blob) {
      files[filePath] = brotliDecompressSync(Buffer.from(await value.arrayBuffer())).toString();
    }
  }

  return files;
}

async function runCli(
  args: string[],
  env: Record<string, string> = {},
  { fastClock = false } = {}
) {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const nodeArgs = fastClock
    ? ['--import', pathToFileURL(join(__dirname, 'fast-clock.mjs')).href]
    : [];
  const result = await runCommandResultAsync(
    'node',
    [...nodeArgs, ...getParams(indexEntryPoint, args)],
    {
      testPath: workspace,
      timeout: 60_000,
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

  // The CLI never prints a credential.
  expect(result.stdout + result.stderr).not.toContain(API_KEY);
  expect(result.stdout + result.stderr).not.toContain('session-token');

  return result;
}

// Runs `project publish --json` and checks that stdout holds exactly one object that matches the contract.
async function publishJson(
  args: string[],
  env?: Record<string, string>,
  options?: { fastClock?: boolean }
) {
  const { status, stdout, stderr } = await runCli(
    ['project', 'publish', ...args, '--json'],
    env,
    options
  );
  const output = JSON.parse(stdout);

  expect(validatePublishOutput(output), JSON.stringify(validatePublishOutput.errors)).toBe(true);
  expect(status).toBe(output.ok ? 0 : output.humanAction ? 2 : 1);

  return { status, output, stderr };
}

// Runs `project status --json` and checks that stdout holds exactly one object that matches the contract.
async function statusJson(args: string[], env?: Record<string, string>) {
  const { status, stdout } = await runCli(['project', 'status', ...args, '--json'], env);
  const output = JSON.parse(stdout);

  expect(validateStatusOutput(output), JSON.stringify(validateStatusOutput.errors)).toBe(true);
  expect(status).toBe(output.ok ? 0 : 1);

  return { status, output };
}

describe('project publish', () => {
  test('is not listed in the help of the project command', async () => {
    const { stdout } = await runCli(['project', '--help']);

    expect(stdout).toContain('clone');
    expect(stdout).not.toContain('publish');
  });

  test('needs --prod: previews are not available', async () => {
    const { status, output } = await publishJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('PREVIEW_NOT_AVAILABLE');
    expect(requests).toEqual([]);
  });

  test('needs --project', async () => {
    const { status, output } = await publishJson(['.', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('PROJECT_REQUIRED');
    expect(requests).toEqual([]);
  });

  test('uploads the folder to production and prints the accepted publish', async () => {
    writeFiles(workspace, { 'guides/auth.md': '# Auth\n' });

    const { status, output, stderr } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(output).toEqual({
      ok: true,
      publishId: PUBLISH_ID,
      target: 'production',
      publishState: 'building',
      project: {
        id: PROJECT_ID,
        slug: 'docs',
        organizationId: ORGANIZATION.id,
        organizationSlug: 'acme',
        ref: 'acme/docs',
        residency: platformUrl,
        linkedBy: 'flag',
      },
      siteUrl: SITE_URL,
      commitSha: COMMIT_SHA,
      hasChanges: true,
      skipped: { count: 0, files: [] },
    });
    expect(stderr).toContain('Publishing 3 files to docs.');
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(create.url).toBe(`${PUBLISHES_PATH}?target=production`);
    expect(create.headers.authorization).toBe(`Bearer ${API_KEY}`);
    expect(await uploadedFiles(create)).toEqual({
      'redocly.yaml': `residency: ${platformUrl}\n`,
      'index.md': '# Cafe\n',
      'guides/auth.md': '# Auth\n',
    });
  });

  test('with an API key, finds the project by its organization and project slugs, with no list of organizations', async () => {
    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(output.project).toMatchObject({
      id: PROJECT_ID,
      organizationId: ORGANIZATION.id,
      ref: 'acme/docs',
    });
    expect(requestsTo('GET', SLUG_STATUS_PATH)[0].headers.authorization).toBe(`Bearer ${API_KEY}`);
    expect(requestsTo('GET', '/api/orgs')).toEqual([]);
    expect(requestsTo('POST', PUBLISHES_PATH)).toHaveLength(1);
  });

  test('with an API key, asks for the organization of a bare project slug, with no API call', async () => {
    const { status, output } = await publishJson(['.', '--project', 'docs', '--prod']);

    expect(status).toBe(2);
    expect(output.error).toEqual({
      code: 'ORGANIZATION_REQUIRED',
      message:
        'With an API key, name the organization of the project: `--project <organization>/docs`. To see the value, run `redocly project status --project docs` after `redocly login`, with no REDOCLY_AUTHORIZATION.',
    });
    expect(output.humanAction).toEqual({
      type: 'confirm',
      message:
        'Ask the person for the organization of project docs, then run this command again with `--project <organization>/docs`.',
    });
    expect(requests).toEqual([]);
  });

  test('prints the --project value for CI after a publish', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });

    const { status, stdout } = await runCli(
      ['project', 'publish', '.', '--project', 'docs', '--prod'],
      {
        REDOCLY_AUTHORIZATION: '',
      }
    );

    expect(status).toBe(0);
    expect(stdout).toContain('For CI: --project acme/docs\n');
  });

  test('leaves out the files of every .gitignore, .git/info/exclude and the deny-list', async () => {
    git(workspace, ['init', '--quiet']);
    writeFileSync(join(workspace, '.git/info/exclude'), 'private.md\n');
    writeFiles(workspace, {
      '.gitignore': 'dist/\n*.log\n',
      'guides/.gitignore': 'drafts/\n!keep.log\n',
      'guides/auth.md': '# Auth\n',
      'guides/drafts/wip.md': '# Draft\n',
      'guides/keep.log': 'kept\n',
      'debug.log': 'ignored\n',
      'dist/app.js': '',
      'private.md': '# Private\n',
      '.env': 'TOKEN=1\n',
      '.env.local': 'TOKEN=2\n',
      'certs/server.pem': '',
      'certs/server.key': '',
      '.DS_Store': '',
      'node_modules/pkg/index.js': '',
      '.redocly/state.json': '{}',
      '.npmrc': '',
      '.netrc': '',
      '.pypirc': '',
      'keys/id_rsa': '',
      'keys/id_rsa.pub': '',
      'keys/id_ed25519': '',
      'certs/client.p12': '',
      'certs/client.pfx': '',
      'config/credentials.json': '{}',
      'passwords.kdbx': '',
    });

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(output.skipped.count).toBe(22);
    expect(output.skipped.files.sort()).toEqual([
      '.DS_Store',
      '.env',
      '.env.local',
      '.git/',
      '.netrc',
      '.npmrc',
      '.pypirc',
      '.redocly/',
      'certs/client.p12',
      'certs/client.pfx',
      'certs/server.key',
      'certs/server.pem',
      'config/credentials.json',
      'debug.log',
      'dist/app.js',
      'guides/drafts/wip.md',
      'keys/id_ed25519',
      'keys/id_rsa',
      'keys/id_rsa.pub',
      'node_modules/',
      'passwords.kdbx',
      'private.md',
    ]);
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(Object.keys(await uploadedFiles(create)).sort()).toEqual([
      '.gitignore',
      'guides/.gitignore',
      'guides/auth.md',
      'guides/keep.log',
      'index.md',
      'redocly.yaml',
    ]);
  });

  test('applies the .gitignore of the repository root to a docs subfolder', async () => {
    git(workspace, ['init', '--quiet']);
    writeFiles(workspace, {
      '.gitignore': 'docs/internal/\n',
      'docs/index.md': '# Docs\n',
      'docs/internal/notes.md': '# Notes\n',
    });

    const { output } = await publishJson(['docs', '--project', 'acme/docs', '--prod']);

    expect(output.skipped).toEqual({ count: 1, files: ['internal/notes.md'] });
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(await uploadedFiles(create)).toEqual({ 'index.md': '# Docs\n' });
  });

  test('outside a Git repository, leaves out the files of every .gitignore in the folder', async () => {
    writeFiles(workspace, {
      '.gitignore': 'dist/\n*.log\n',
      'guides/.gitignore': 'drafts/\n!keep.log\n',
      'guides/auth.md': '# Auth\n',
      'guides/drafts/wip.md': '# Draft\n',
      'guides/keep.log': 'kept\n',
      'debug.log': 'ignored\n',
      'dist/app.js': '',
      '.env': 'TOKEN=1\n',
    });

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(output.skipped.files.sort()).toEqual(['.env', 'debug.log', 'dist/', 'guides/drafts/']);
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(Object.keys(await uploadedFiles(create)).sort()).toEqual([
      '.gitignore',
      'guides/.gitignore',
      'guides/auth.md',
      'guides/keep.log',
      'index.md',
      'redocly.yaml',
    ]);
  });

  test.each<{
    name: string;
    repository: boolean;
    files: Record<string, string>;
    skipped: string[];
    message: string;
  }>([
    {
      name: 'in a Git repository',
      repository: true,
      files: { '.gitignore': 'docs/\n', 'docs/index.md': '# Docs\n' },
      skipped: ['index.md'],
      message:
        'The folder has no file to publish: the ignore rules of Git and the files that are never published exclude all of them.',
    },
    {
      name: 'outside a Git repository',
      repository: false,
      files: { 'docs/.gitignore': '*\n', 'docs/index.md': '# Docs\n' },
      skipped: ['.gitignore', 'index.md'],
      message:
        'The folder has no file to publish: its .gitignore files and the files that are never published exclude all of them.',
    },
  ])(
    'refuses a folder in which the upload filter leaves no file, $name',
    async ({ repository, files, skipped, message }) => {
      if (repository) git(workspace, ['init', '--quiet']);
      writeFiles(workspace, files);

      const { status, output } = await publishJson(['docs', '--project', 'acme/docs', '--prod']);

      expect(status).toBe(1);
      expect(output.error).toEqual({ code: 'NOTHING_TO_PUBLISH', message });
      expect(output.skipped.count).toBe(skipped.length);
      expect(output.skipped.files.sort()).toEqual(skipped);
      expect(requestsTo('POST', PUBLISHES_PATH)).toEqual([]);
    }
  );

  test('refuses a path that does not exist', async () => {
    const { status, output } = await publishJson(['missing', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error).toEqual({ code: 'INVALID_ARGUMENTS', message: 'missing does not exist.' });
  });

  test('publishes a folder whose only docs file is an API description', async () => {
    writeFiles(workspace, { 'api/openapi.yaml': 'openapi: 3.1.0\n' });

    const { status } = await publishJson(['api', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
  });

  test.each<{ name: string; files: Record<string, string>; path: string; message: string }>([
    {
      name: 'a code repository root with no redocly.yaml, and suggests its docs folder',
      files: { 'app/package.json': '{}', 'app/docs/index.md': '# Docs\n', 'app/README.md': '' },
      path: 'app',
      message:
        'app is not a docs folder: it has package.json and no redocly.yaml. Did you mean `app/docs`?',
    },
    {
      name: 'a code repository root, and suggests its API description',
      files: { 'app/go.mod': '', 'app/openapi.yaml': 'openapi: 3.1.0\n' },
      path: 'app',
      message:
        'app is not a docs folder: it has go.mod and no redocly.yaml. Did you mean `app/openapi.yaml`?',
    },
    {
      name: 'a folder with no docs',
      files: { 'notes/todo.txt': '' },
      path: 'notes',
      message:
        'notes is not a docs folder: it has no redocly.yaml, Markdown file or API description.',
    },
  ])('refuses $name', async ({ files, path, message }) => {
    writeFiles(workspace, files);

    const { status, output } = await publishJson([path, '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error).toEqual({ code: 'NOT_A_DOCS_FOLDER', message });
    expect(requests).toEqual([]);
  });

  test.each([
    { name: 'the home folder', path: () => home },
    { name: 'the root of the file system', path: () => '/' },
  ])('always refuses $name', async ({ path }) => {
    writeFiles(home, { 'redocly.yaml': '', 'index.md': '# Home\n' });

    const { output } = await publishJson([path(), '--project', 'acme/docs', '--prod']);

    expect(output.error.code).toBe('NOT_A_DOCS_FOLDER');
    expect(requests).toEqual([]);
  });

  test('refuses a clone of a Redocly project', async () => {
    git(workspace, ['init', '--quiet']);
    git(workspace, ['remote', 'add', 'origin', `${platformUrl}/api/orgs/acme/projects/docs/git`]);

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('GIT_CHECKOUT');
    expect(requests).toEqual([]);
  });

  test.each([
    { name: 'git is not installed', script: undefined },
    { name: 'git fails to read the origin', script: 'exit 128' },
    // `$3` is the git command after `-C <folder>`; exit 2 means there is no origin remote.
    { name: 'git fails to list the files', script: '[ "$3" = remote ] && exit 2; exit 128' },
  ])('fails with GIT_FAILED when $name', async ({ script }) => {
    mkdirSync(join(workspace, '.git'));

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod'], {
      PATH: pathWithGit(script),
    });

    expect(status).toBe(1);
    expect(output.error).toEqual({
      code: 'GIT_FAILED',
      message: `Git could not read ${workspace}. Run \`git status\` there to see why.`,
    });
    expect(requestsTo('POST', PUBLISHES_PATH)).toEqual([]);
  });

  test('asks for a login when there are no credentials', async () => {
    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(2);
    expect(output.error.code).toBe('LOGIN_REQUIRED');
    expect(output.humanAction).toEqual({
      type: 'confirm',
      message: 'Ask the person to run `redocly login` in a terminal, then run this command again.',
    });
    expect(requests).toEqual([]);
  });

  test('publishes with the session of the login command', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });

    const { status } = await publishJson(['.', '--project', 'docs', '--prod'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(0);
    expect(requestsTo('POST', PUBLISHES_PATH)[0].headers).toMatchObject({
      cookie: 'accessToken=session-token',
    });
  });

  test('asks for a login when the session expired', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });
    reply('GET', '/api/session', { status: 401, body: {} });
    reply('POST', '/api/device-rotate-token', { status: 400, body: {} });

    const { status, output } = await publishJson(['.', '--project', 'docs', '--prod'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(2);
    expect(output.error.code).toBe('LOGIN_REQUIRED');
  });

  test('asks for a login when the API refuses the session', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });
    reply('GET', '/api/orgs', { status: 401, body: { title: 'Unauthorized' } });

    const { status, output } = await publishJson(['.', '--project', 'docs', '--prod'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(2);
    expect(output.error.code).toBe('LOGIN_REQUIRED');
  });

  test('fails with INVALID_API_KEY when the API refuses REDOCLY_AUTHORIZATION', async () => {
    reply('GET', SLUG_STATUS_PATH, { status: 401, body: { title: 'Unauthorized' } });

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('INVALID_API_KEY');
  });

  test('sends the anonymous ID of the installation on login and publish, also with telemetry off', async () => {
    const anonymousId = 'ann_01JF2CAPTEFVS9BPG3V6TWQQJ9';
    writeFiles(home, { '.redocly/redocly-cli-anonymous-id': anonymousId });
    const env = { REDOCLY_AUTHORIZATION: '', REDOCLY_TELEMETRY: 'off' };

    await runCli(['login', '--residency', platformUrl], env);
    await publishJson(['.', '--project', 'docs', '--prod'], env);

    for (const path of ['/api/device-authorize', PUBLISHES_PATH]) {
      expect(requestsTo('POST', path)[0].headers).toMatchObject({
        'x-redocly-client': expect.stringMatching(/^redocly-cli\/\d+\.\d+\.\d+/),
        'x-redocly-anonymous-id': anonymousId,
      });
    }
  });

  test('fails with PROJECT_NOT_FOUND when no organization has the project', async () => {
    const { status, output } = await publishJson(['.', '--project', 'acme/unknown', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('PROJECT_NOT_FOUND');
    expect(requestsTo('POST', PUBLISHES_PATH)).toEqual([]);
  });

  test('with a session, finds a project slug in an organization after the first page of organizations', async () => {
    const otherOrganizations = Array.from({ length: 100 }, (_, index) => ({
      id: `org_${index}`,
      slug: `other-${index}`,
      name: 'Other',
    }));
    reply(
      'GET',
      '/api/orgs',
      {
        status: 200,
        body: {
          object: 'list',
          page: { nextPage: '/orgs?limit=100&after=cursor-2' },
          data: otherOrganizations,
        },
      },
      { status: 200, body: { object: 'list', page: { nextPage: null }, data: [ORGANIZATION] } }
    );

    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });

    const { status, output } = await publishJson(['.', '--project', 'docs', '--prod'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(0);
    expect(output.project.organizationId).toBe(ORGANIZATION.id);
    const [, secondPage] = requestsTo('GET', '/api/orgs');
    expect(new URL(secondPage.url, platformUrl).searchParams.get('after')).toBe('cursor-2');
  });

  test.each([
    {
      reply: { status: 403, body: { title: 'Forbidden', code: 'NOT_ALLOWED' } },
      code: 'NOT_ALLOWED',
    },
    { reply: { status: 404, body: { title: 'Not Found' } }, code: 'PROJECT_NOT_FOUND' },
    {
      reply: {
        status: 409,
        body: {
          title: 'Conflict',
          code: 'GIT_CONNECTED',
          repositoryUrl: 'https://github.com/acme/docs',
        },
      },
      code: 'GIT_CONNECTED',
    },
    { reply: { status: 409, body: { title: 'Conflict', code: 'HEAD_MOVED' } }, code: 'HEAD_MOVED' },
    {
      reply: { status: 413, body: { title: 'Content Too Large', code: 'UPLOAD_TOO_LARGE' } },
      code: 'UPLOAD_TOO_LARGE',
    },
    {
      reply: {
        status: 429,
        body: { title: 'Too Many Requests' },
        headers: { 'retry-after': '30' },
      },
      code: 'RATE_LIMITED',
    },
    { reply: { status: 500, body: { title: 'Internal Server Error' } }, code: 'SERVER_ERROR' },
    { reply: { status: 418, body: { title: 'Teapot', code: 'NEW_CODE' } }, code: 'NEW_CODE' },
  ])('passes the API answer $reply.status $code through', async ({ reply: answer, code }) => {
    reply('POST', PUBLISHES_PATH, answer);

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe(code);
    expect(requestsTo('POST', PUBLISHES_PATH)).toHaveLength(1);
  });

  test('reports the repository of a Git-connected project and the wait of a rate limit', async () => {
    reply('POST', PUBLISHES_PATH, {
      status: 409,
      body: {
        title: 'Conflict',
        code: 'GIT_CONNECTED',
        repositoryUrl: 'https://github.com/acme/docs',
      },
    });
    const gitConnected = await publishJson(['.', '--project', 'acme/docs', '--prod']);
    reply('POST', PUBLISHES_PATH, { status: 429, body: {}, headers: { 'retry-after': '30' } });
    const rateLimited = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(gitConnected.output.project).toMatchObject({
      gitConnected: true,
      repositoryUrl: 'https://github.com/acme/docs',
    });
    expect(rateLimited.output.error.retryAfterSeconds).toBe(30);
  });

  test('sends the create call again after a lost connection', async () => {
    reply('POST', PUBLISHES_PATH, 'close', 'close', { status: 201, body: publish() });

    const { status } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(requestsTo('POST', PUBLISHES_PATH)).toHaveLength(3);
  });

  test('fails with SERVICE_UNAVAILABLE after 2 retries of a 503', async () => {
    reply('POST', PUBLISHES_PATH, { status: 503, body: { title: 'Service Unavailable' } });

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(requestsTo('POST', PUBLISHES_PATH)).toHaveLength(3);
  });

  test('with --wait, polls every 3 seconds, honours Retry-After, and gives the live site', async () => {
    reply(
      'GET',
      PUBLISH_PATH,
      { status: 429, body: {}, headers: { 'retry-after': '4' } },
      { status: 200, body: publish({ status: 'succeeded', buildUrl: BUILD_URL }) }
    );

    const { status, output } = await publishJson([
      '.',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(status).toBe(0);
    expect(output).toMatchObject({
      publishState: 'published',
      siteUrl: SITE_URL,
      buildUrl: BUILD_URL,
    });
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    const [rateLimited, succeeded] = requestsTo('GET', PUBLISH_PATH);
    expect(rateLimited.receivedAt - create.receivedAt).toBeGreaterThanOrEqual(3000);
    expect(succeeded.receivedAt - rateLimited.receivedAt).toBeGreaterThanOrEqual(4000);
  }, 30_000);

  test('with --wait, keeps polling after a 503 and a lost connection', async () => {
    reply(
      'GET',
      PUBLISH_PATH,
      { status: 503, body: {}, headers: { 'retry-after': '4' } },
      // The client sends a GET request 3 times before it gives up on the connection.
      'close',
      'close',
      'close',
      { status: 200, body: publish({ status: 'succeeded', buildUrl: BUILD_URL }) }
    );

    const { status, output } = await publishJson([
      '.',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(status).toBe(0);
    expect(output.publishState).toBe('published');
    const polls = requestsTo('GET', PUBLISH_PATH);
    expect(polls).toHaveLength(5);
    expect(polls[1].receivedAt - polls[0].receivedAt).toBeGreaterThanOrEqual(4000);
  }, 30_000);

  test('with --wait, gives the build errors of a failed build', async () => {
    const failed = {
      status: 'failed',
      failure: {
        reason: 'build',
        message: 'The build failed with 2 errors. The live site did not change.',
      },
      buildUrl: BUILD_URL,
      buildErrorCount: 2,
      buildErrors: [
        {
          file: 'guides/auth.md',
          line: 14,
          message: 'Link to ./tokens.md is broken.',
          code: 'BROKEN_LINK',
        },
        { file: null, line: null, message: "Unknown key 'navbr' in redocly.yaml.", code: 'ERROR' },
      ],
    };
    reply('POST', PUBLISHES_PATH, { status: 200, body: publish(failed) });

    const { status, output } = await publishJson([
      '.',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(status).toBe(1);
    expect(output).toMatchObject({
      error: { code: 'BUILD_FAILED', message: failed.failure.message },
      publishId: PUBLISH_ID,
      publishState: 'failed',
      buildUrl: BUILD_URL,
      buildErrorCount: 2,
      buildErrors: failed.buildErrors,
    });
  });

  test.each([
    {
      publish: { status: 'failed', failure: { reason: 'checks', message: 'A check failed.' } },
      code: 'CHECKS_FAILED',
    },
    {
      publish: {
        status: 'failed',
        failure: { reason: 'deployment', message: 'The deployment failed.' },
      },
      code: 'DEPLOY_FAILED',
    },
    { publish: { status: 'superseded' }, code: 'PUBLISH_SUPERSEDED' },
  ])('with --wait, fails with $code', async ({ publish: fields, code }) => {
    reply('POST', PUBLISHES_PATH, { status: 200, body: publish(fields) });

    const { status, output } = await publishJson([
      '.',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(status).toBe(1);
    expect(output.error.code).toBe(code);
    expect(output.publishId).toBe(PUBLISH_ID);
  });

  test('with --wait, stops after 10 minutes with WAIT_TIMEOUT', async () => {
    reply('GET', PUBLISH_PATH, { status: 200, body: publish() });

    const { status, output } = await publishJson(
      ['.', '--project', 'acme/docs', '--prod', '--wait'],
      {},
      { fastClock: true }
    );

    expect(status).toBe(1);
    expect(output).toMatchObject({
      error: {
        code: 'WAIT_TIMEOUT',
        message: expect.stringContaining('`redocly project status --project acme/docs`'),
      },
      publishId: PUBLISH_ID,
      commitSha: COMMIT_SHA,
      publishState: 'building',
    });
    expect(requestsTo('GET', PUBLISH_PATH)).toHaveLength(1);
  }, 30_000);

  test.each([
    {
      name: 'NOT_ALLOWED when the login may not publish to production',
      status: { canPublishProd: false },
      code: 'NOT_ALLOWED',
    },
    {
      name: 'GIT_CONNECTED when the project gets its files from a Git provider',
      status: {
        gitConnected: true,
        repositoryUrl: 'https://github.com/acme/docs',
        canPublishProd: false,
      },
      code: 'GIT_CONNECTED',
    },
    {
      name: 'UPLOAD_TOO_LARGE when the files are over the limit',
      status: { limits: { maxBytes: 10, maxFiles: null } },
      code: 'UPLOAD_TOO_LARGE',
    },
  ])('refuses before the upload with $name', async ({ status: fields, code }) => {
    reply('GET', STATUS_PATH, { status: 200, body: projectStatus(fields) });

    const { status, output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(1);
    expect(output.error.code).toBe(code);
    expect(requestsTo('GET', STATUS_PATH)).toHaveLength(1);
    expect(requestsTo('POST', PUBLISHES_PATH)).toEqual([]);
  });

  test('compares the compressed size of the upload with the limit', async () => {
    writeFiles(workspace, { 'guides/long.md': '# Long\n'.repeat(30_000) });
    reply('GET', STATUS_PATH, {
      status: 200,
      body: projectStatus({ limits: { maxBytes: 100_000, maxFiles: null } }),
    });

    const { status } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    expect(requestsTo('POST', PUBLISHES_PATH)).toHaveLength(1);
  });

  test('names the repository of a Git-connected project before the upload', async () => {
    reply('GET', STATUS_PATH, {
      status: 200,
      body: projectStatus({ gitConnected: true, repositoryUrl: 'https://github.com/acme/docs' }),
    });

    const { output } = await publishJson(['.', '--project', 'acme/docs', '--prod']);

    expect(output.project).toMatchObject({
      gitConnected: true,
      repositoryUrl: 'https://github.com/acme/docs',
    });
  });

  test('bundles a single API description and uploads it as index.yaml only', async () => {
    writeFiles(workspace, {
      'api/openapi.yaml': outdent`
        ${CAFE_API}
        paths:
          /menu:
            get:
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        $ref: ./schemas/menu.yaml
      `,
      'api/schemas/menu.yaml': 'type: array\n',
      'api/server.js': '',
    });

    const { status, output } = await publishJson([
      'api/openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
    ]);

    expect(status).toBe(0);
    expect(output.skipped).toEqual({ count: 0, files: [] });
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(await uploadedFiles(create)).toEqual({
      'index.yaml': outdent`
        ${CAFE_API}
        paths:
          /menu:
            get:
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/menu'
        components:
          schemas:
            menu:
              type: array

      `,
    });
  });

  test('bundles the root of an API alias of redocly.yaml', async () => {
    writeFiles(workspace, {
      'redocly.yaml': outdent`
        residency: ${platformUrl}
        apis:
          cafe@v1:
            root: api/openapi.yaml
      `,
      'api/openapi.yaml': `${CAFE_API}\npaths: {}`,
    });

    const { status } = await publishJson(['cafe@v1', '--project', 'acme/docs', '--prod']);

    expect(status).toBe(0);
    const [create] = requestsTo('POST', PUBLISHES_PATH);
    expect(await uploadedFiles(create)).toEqual({
      'index.yaml': `${CAFE_API}\npaths: {}\ncomponents: {}\n`,
    });
  });

  test.each([
    {
      name: 'an unresolved $ref',
      content: `${CAFE_API}\npaths:\n  $ref: ./missing.yaml`,
    },
    { name: 'a file that is not an API description', content: 'title: Cafe\n' },
  ])('fails with BUNDLE_FAILED for $name, with no upload', async ({ content }) => {
    writeFiles(workspace, { 'openapi.yaml': content });

    const { status, output } = await publishJson([
      'openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
    ]);

    expect(status).toBe(1);
    expect(output.error.code).toBe('BUNDLE_FAILED');
    expect(output.error.message).toMatch(/^openapi\.yaml does not bundle: /);
    expect(requestsTo('POST', PUBLISHES_PATH)).toEqual([]);
  });

  test('asks for a login before it reads the files', async () => {
    writeFiles(workspace, { 'openapi.yaml': 'title: Cafe\n' });

    const { status, output } = await publishJson(
      ['openapi.yaml', '--project', 'acme/docs', '--prod'],
      {
        REDOCLY_AUTHORIZATION: '',
      }
    );

    expect(status).toBe(2);
    expect(output.error.code).toBe('LOGIN_REQUIRED');
  });

  test('gives build errors of index.yaml the input path and no line', async () => {
    writeFiles(workspace, { 'api/openapi.yaml': `${CAFE_API}\npaths: {}` });
    const buildErrors = [
      { file: 'index.yaml', line: 14, message: 'Unknown key.', code: 'ERROR' },
      { file: null, line: null, message: 'The build stopped.', code: 'ERROR' },
    ];
    reply('POST', PUBLISHES_PATH, {
      status: 201,
      body: publish({
        status: 'failed',
        failure: { reason: 'build', message: 'The build failed.' },
        buildErrors,
        buildErrorCount: 2,
      }),
    });

    const { output } = await publishJson([
      'api/openapi.yaml',
      '--project',
      'acme/docs',
      '--prod',
      '--wait',
    ]);

    expect(output.error.code).toBe('BUILD_FAILED');
    expect(output.buildErrors).toEqual([
      { file: 'api/openapi.yaml', line: null, message: 'Unknown key.', code: 'ERROR' },
      buildErrors[1],
    ]);
  });
});

describe('project status', () => {
  test('fails with GIT_FAILED when git fails', async () => {
    mkdirSync(join(workspace, '.git'));

    const { status, output } = await statusJson(['.', '--project', 'acme/docs'], {
      PATH: pathWithGit('exit 128'),
    });

    expect(status).toBe(1);
    expect(output.error.code).toBe('GIT_FAILED');
  });

  test('reports the login, the project and the state of production', async () => {
    const { status, output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(0);
    expect(output).toEqual({
      ok: true,
      login: {
        loggedIn: true,
        method: 'api-key',
        residency: platformUrl,
        organizationId: ORGANIZATION.id,
        organizationSlug: 'acme',
      },
      mode: 'folder',
      input: { path: '.', kind: 'folder' },
      project: {
        id: PROJECT_ID,
        slug: 'docs',
        organizationId: ORGANIZATION.id,
        organizationSlug: 'acme',
        ref: 'acme/docs',
        residency: platformUrl,
        linkedBy: 'flag',
        gitConnected: false,
      },
      canPublishProd: true,
      publishState: 'published',
      siteUrl: SITE_URL,
      commitSha: COMMIT_SHA,
      buildUrl: BUILD_URL,
    });
    expect(requestsTo('GET', STATUS_PATH)[0].headers.authorization).toBe(`Bearer ${API_KEY}`);
  });

  test('prints the --project value for CI', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });

    const { status, stdout } = await runCli(['project', 'status', '.', '--project', 'docs'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(0);
    expect(stdout).toContain('Project: docs\nFor CI: --project acme/docs\n');
  });

  test('with an API key, fails with ORGANIZATION_REQUIRED for a bare project slug, with no API call', async () => {
    const { status, output } = await statusJson(['.', '--project', 'docs']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('ORGANIZATION_REQUIRED');
    expect(output).not.toHaveProperty('humanAction');
    expect(requests).toEqual([]);
  });

  test.each([
    { publishState: 'unpublished', commitSha: undefined, buildUrl: undefined },
    { publishState: 'building' },
    {
      publishState: 'failed',
      buildErrorCount: 1,
      buildErrors: [
        { file: 'index.md', line: 3, message: 'Link to ./a.md is broken.', code: 'BROKEN_LINK' },
      ],
    },
  ])('reports the $publishState state of the API unchanged', async (fields) => {
    reply('GET', STATUS_PATH, { status: 200, body: projectStatus(fields) });

    const { status, output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(0);
    expect(output).toMatchObject(JSON.parse(JSON.stringify(fields)));
  });

  test('reports a Git-connected project and a login that may not publish', async () => {
    reply('GET', STATUS_PATH, {
      status: 200,
      body: projectStatus({
        gitConnected: true,
        repositoryUrl: 'https://github.com/acme/docs',
        canPublishProd: false,
      }),
    });

    const { output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(output.canPublishProd).toBe(false);
    expect(output.project).toMatchObject({
      gitConnected: true,
      repositoryUrl: 'https://github.com/acme/docs',
    });
  });

  test('reports a project with no login, with no state and no API call', async () => {
    const { status, output } = await statusJson(['.', '--project', 'acme/docs'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(0);
    expect(output).toEqual({
      ok: true,
      login: { loggedIn: false },
      mode: 'folder',
      input: { path: '.', kind: 'folder' },
      project: null,
      canPublishProd: false,
    });
    expect(requests).toEqual([]);
  });

  test('reports an expired session as no login', async () => {
    await runCli(['login', '--residency', platformUrl], { REDOCLY_AUTHORIZATION: '' });
    reply('GET', '/api/orgs', { status: 401, body: { title: 'Unauthorized' } });

    const { status, output } = await statusJson(['.', '--project', 'docs'], {
      REDOCLY_AUTHORIZATION: '',
    });

    expect(status).toBe(0);
    expect(output.login).toEqual({ loggedIn: false });
    expect(output).not.toHaveProperty('publishState');
  });

  test('reports a folder with no --project as unpublished, with no API call', async () => {
    const { status, output } = await statusJson(['.']);

    expect(status).toBe(0);
    expect(output).toMatchObject({
      login: { loggedIn: true, method: 'api-key', residency: platformUrl },
      project: null,
      canPublishProd: false,
      publishState: 'unpublished',
    });
    expect(requests).toEqual([]);
  });

  test('reports a clone of a Redocly project as git mode, with no API call', async () => {
    git(workspace, ['init', '--quiet']);
    git(workspace, ['remote', 'add', 'origin', `${platformUrl}/api/orgs/acme/projects/docs/git`]);

    const { status, output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(0);
    expect(output).toMatchObject({
      mode: 'git',
      project: null,
      canPublishProd: false,
      publishState: 'unpublished',
    });
    expect(requests).toEqual([]);
  });

  test('reports the kind of input: an API description file or an API alias', async () => {
    writeFiles(workspace, {
      'redocly.yaml': outdent`
        residency: ${platformUrl}
        apis:
          cafe@v1:
            root: api/openapi.yaml
      `,
      'api/openapi.yaml': 'openapi: 3.1.0\n',
    });

    const file = await statusJson(['api/openapi.yaml', '--project', 'acme/docs']);
    const alias = await statusJson(['cafe@v1', '--project', 'acme/docs']);

    expect(file.output.input).toEqual({ path: 'api/openapi.yaml', kind: 'file' });
    expect(alias.output.input).toEqual({ path: 'cafe@v1', kind: 'alias' });
  });

  test.each([
    { path: 'missing', code: 'INVALID_ARGUMENTS' },
    { path: 'notes', code: 'NOT_A_DOCS_FOLDER' },
  ])('fails with $code for the path $path', async ({ path, code }) => {
    writeFiles(workspace, { 'notes/todo.txt': '' });

    const { status, output } = await statusJson([path, '--project', 'acme/docs']);

    expect(status).toBe(1);
    expect(output.error.code).toBe(code);
    expect(requests).toEqual([]);
  });

  test('fails with PROJECT_NOT_FOUND when no organization has the project', async () => {
    const { status, output } = await statusJson(['.', '--project', 'acme/unknown']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('PROJECT_NOT_FOUND');
  });

  test('fails with INVALID_API_KEY when the API refuses REDOCLY_AUTHORIZATION', async () => {
    reply('GET', SLUG_STATUS_PATH, { status: 401, body: { title: 'Unauthorized' } });

    const { status, output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(1);
    expect(output.error.code).toBe('INVALID_API_KEY');
  });

  test.each([
    {
      reply: { status: 403, body: { title: 'Forbidden', code: 'NOT_ALLOWED' } },
      code: 'NOT_ALLOWED',
    },
    { reply: { status: 404, body: { title: 'Not Found' } }, code: 'PROJECT_NOT_FOUND' },
    {
      reply: { status: 429, body: {}, headers: { 'retry-after': '30' } },
      code: 'RATE_LIMITED',
    },
    { reply: { status: 503, body: {} }, code: 'SERVICE_UNAVAILABLE' },
    { reply: 'close' as const, code: 'SERVICE_UNAVAILABLE' },
    { reply: { status: 500, body: {} }, code: 'SERVER_ERROR' },
  ])('fails with $code for the API answer $reply.status', async ({ reply: answer, code }) => {
    reply('GET', STATUS_PATH, answer);

    const { status, output } = await statusJson(['.', '--project', 'acme/docs']);

    expect(status).toBe(1);
    expect(output.error.code).toBe(code);
  });
});
