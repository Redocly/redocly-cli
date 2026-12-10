import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getParams, runCommandAsync } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

type Request = { method?: string; url?: string; cookie?: string; authorization?: string };

let server: Server;
let port: number;
let home: string;
const requests: Request[] = [];

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status;
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(body));
}

beforeAll(async () => {
  server = createServer((request, response) => {
    request.resume();
    requests.push({
      method: request.method,
      url: request.url,
      cookie: request.headers.cookie,
      authorization: request.headers.authorization,
    });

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
  home = mkdtempSync(join(tmpdir(), 'redocly-push-credentials-'));
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

function runCli(args: string[]) {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

  return runCommandAsync('node', getParams(indexEntryPoint, args), {
    env: {
      HOME: home,
      USERPROFILE: home,
      REDOCLY_AUTHORIZATION: '',
      ACTIONS_ID_TOKEN_REQUEST_URL: '',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: '',
      REDOCLY_TELEMETRY: 'off',
      NO_PROXY: '',
      no_proxy: '',
    },
  });
}

function runPush() {
  return runCli([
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
  ]);
}

function withoutPort(output: string) {
  return output.replaceAll(`127.0.0.1:${port}`, '127.0.0.1:<port>');
}

describe('push', () => {
  test('pushes with the session of the login command', async () => {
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
