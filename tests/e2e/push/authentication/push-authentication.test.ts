import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getParams, runCommandAsync } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

type Request = {
  method?: string;
  url?: string;
  authorization?: string;
  cookie?: string;
  body: string;
};

let server: Server;
let port: number;
let home: string;
let exchangeResponse: 'ok' | 'forbidden' | 'redirect' = 'forbidden';
let acceptsPush = false;
const requests: Request[] = [];

async function readBody(request: IncomingMessage) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
  }
  return body;
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status;
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(body));
}

beforeAll(async () => {
  server = createServer(async (request, response) => {
    requests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      cookie: request.headers.cookie,
      body: await readBody(request),
    });

    if (request.url?.startsWith('/token')) {
      sendJson(response, 200, { value: 'github-jwt' });
      return;
    }

    if (request.url?.endsWith('/oidc-credentials')) {
      if (exchangeResponse === 'redirect') {
        response.statusCode = 307;
        response.setHeader('location', `http://127.0.0.1:${port}/elsewhere`);
        response.end();
        return;
      }

      if (exchangeResponse === 'ok') {
        sendJson(response, 201, {
          object: 'oidcCredential',
          apiKey: 'sk_oidc.a.b',
          expiresAt: '2026-01-01T01:00:00.000Z',
          oidcTrustId: 'oidct_1',
        });
        return;
      }

      sendJson(response, 403, {
        title: 'No trusted repository matches the token',
        detail: 'repository: acme/docs, ref: refs/heads/main.',
      });
      return;
    }

    if (acceptsPush && request.url?.startsWith('/api/orgs/cafe/projects/docs/')) {
      const route = `${request.method} ${request.url.replace('/api/orgs/cafe/projects/docs/', '')}`;
      const answers: Record<string, [number, unknown]> = {
        'GET sources': [
          200,
          { object: 'list', page: {}, data: [{ branchName: 'main', contentPath: '' }] },
        ],
        'POST remotes': [201, { id: 'remote_1', mountPath: 'docs/cafe', mountBranchName: 'main' }],
        'POST pushes': [201, { id: 'push_1' }],
        'GET pushes/push_1': [
          200,
          {
            id: 'push_1',
            isMainBranch: false,
            isOutdated: false,
            hasChanges: true,
            commit: {},
            status: {
              preview: {
                deploy: { url: 'https://preview.test', status: 'success' },
                scorecard: [],
              },
            },
          },
        ],
      };
      const [status, body] = answers[route] ?? [404, {}];

      sendJson(response, status, body);
      return;
    }

    if (request.url === '/api/device-authorize') {
      sendJson(response, 200, {
        device_code: 'device-code',
        user_code: 'CAFE-CODE',
        verification_uri: 'redocly-test:device',
        verification_uri_complete: 'redocly-test:device?user_code=CAFE-CODE',
        interval: 0,
        expires_in: 30,
      });
      return;
    }

    if (request.url === '/api/device-token') {
      sendJson(response, 200, {
        access_token: 'session-token',
        refresh_token: 'refresh-token',
        token_type: 'Bearer',
        expires_in: 3600,
      });
      return;
    }

    if (request.url === '/api/session') {
      const isSignedIn = request.headers.cookie?.includes('accessToken=session-token');
      sendJson(response, isSignedIn ? 200 : 401, isSignedIn ? { user: { id: 'usr_cafe' } } : {});
      return;
    }

    sendJson(response, 403, {
      title: 'The project does not accept this push',
      detail: 'Forbidden',
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  requests.length = 0;
  exchangeResponse = 'forbidden';
  acceptsPush = false;
  home = mkdtempSync(join(tmpdir(), 'redocly-push-authentication-'));
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

function runCli(args: string[], { inGitHubActions = false, idToken = '' } = {}) {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

  return runCommandAsync('node', getParams(indexEntryPoint, args), {
    env: {
      HOME: home,
      USERPROFILE: home,
      REDOCLY_AUTHORIZATION: '',
      ACTIONS_ID_TOKEN_REQUEST_URL: inGitHubActions
        ? `http://127.0.0.1:${port}/token?api-version=2`
        : '',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: inGitHubActions ? 'runner-token' : '',
      REDOCLY_ID_TOKEN: idToken,
      REDOCLY_TELEMETRY: 'off',
      NO_PROXY: '',
      no_proxy: '',
    },
  });
}

function runPush(options?: { inGitHubActions?: boolean; idToken?: string; extraArgs?: string[] }) {
  return runCli(
    [
      'push',
      join(__dirname, 'openapi.yaml'),
      '--organization',
      'cafe',
      '--project',
      'docs',
      '--domain',
      `http://127.0.0.1:${port}`,
      '--mount-path',
      'docs/cafe',
      '--branch',
      'main',
      '--author',
      'Redocly <cafe@redocly.com>',
      '--message',
      'Push the Cafe API',
      ...(options?.extraArgs ?? []),
    ],
    options
  );
}

function withoutPort(output: string) {
  return output.replaceAll(`127.0.0.1:${port}`, '127.0.0.1:<port>');
}

describe('push', () => {
  test('authenticates with the API key exchanged for a GitHub Actions OIDC token', async () => {
    exchangeResponse = 'ok';

    await runPush({ inGitHubActions: true });

    expect(requests.slice(0, 2)).toEqual([
      {
        method: 'GET',
        url: `/token?api-version=2&audience=${encodeURIComponent(`http://127.0.0.1:${port}`)}`,
        authorization: 'bearer runner-token',
        cookie: undefined,
        body: '',
      },
      {
        method: 'POST',
        url: '/api/orgs/cafe/projects/docs/oidc-credentials',
        authorization: undefined,
        cookie: undefined,
        body: JSON.stringify({ idToken: 'github-jwt' }),
      },
    ]);
    expect(
      requests.find(
        ({ url }) => url?.startsWith('/api/orgs/') && !url.endsWith('/oidc-credentials')
      )
    ).toMatchObject({
      authorization: 'Bearer sk_oidc.a.b',
      cookie: undefined,
    });
  }, 30_000);

  test('exchanges the token of REDOCLY_ID_TOKEN once for the upload and the deployment wait', async () => {
    exchangeResponse = 'ok';
    acceptsPush = true;

    const output = await runPush({
      idToken: 'gitlab-jwt',
      extraArgs: ['--wait-for-deployment'],
    });

    expect(output).toContain('Preview deploy success.');
    expect(requests.filter(({ url }) => url?.endsWith('/oidc-credentials'))).toEqual([
      {
        method: 'POST',
        url: '/api/orgs/cafe/projects/docs/oidc-credentials',
        authorization: undefined,
        cookie: undefined,
        body: JSON.stringify({ idToken: 'gitlab-jwt' }),
      },
    ]);
    expect(requests.map(({ method, url }) => `${method} ${url}`)).toContain(
      'GET /api/orgs/cafe/projects/docs/pushes/push_1'
    );
    expect(
      requests
        .filter(({ url }) => url?.startsWith('/api/orgs/') && !url.endsWith('/oidc-credentials'))
        .every(({ authorization }) => authorization === 'Bearer sk_oidc.a.b')
    ).toBe(true);
  }, 30_000);

  test('exchanges the GitHub Actions OIDC token and shows why the platform refused it', async () => {
    const output = await runPush({ inGitHubActions: true });

    expect(withoutPort(output)).toMatchSnapshot();
    expect(requests).toHaveLength(2);
  }, 30_000);

  test('does not follow a redirect of the exchange with the GitHub Actions OIDC token', async () => {
    exchangeResponse = 'redirect';

    const output = await runPush({ inGitHubActions: true });

    expect(output).toContain('Failed to exchange the OIDC token for an API key.');
    expect(requests.map(({ url }) => url)).not.toContain('/elsewhere');
  }, 30_000);

  test('authenticates with the session of the login command', async () => {
    const login = await runCli(['login', '--residency', `http://127.0.0.1:${port}`]);
    expect(login).toContain('Logged in');
    requests.length = 0;

    const output = await runPush();

    expect(withoutPort(output)).toMatchSnapshot();
    expect(requests.find(({ url }) => url?.startsWith('/api/orgs/'))).toMatchObject({
      cookie: 'accessToken=session-token',
      authorization: undefined,
    });
  }, 30_000);

  test('explains how to sign in when there are no credentials', async () => {
    const output = await runPush();

    expect(withoutPort(output)).toMatchSnapshot();
    expect(requests).toEqual([]);
  }, 30_000);
});
