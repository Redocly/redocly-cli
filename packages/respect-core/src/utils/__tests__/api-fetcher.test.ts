import { logger } from '@redocly/openapi-core';

import type { OperationMethod, Step, TestContext } from '../../types.js';
import { normalizeHeaders, isXmlContentType, ApiFetcher } from '../api-fetcher.js';

describe('normalizeHeaders', () => {
  it('should return empty object if no headers', () => {
    const result = normalizeHeaders(undefined);
    expect(result).toEqual({});
  });

  it('should return empty object if empty headers', () => {
    const result = normalizeHeaders({});
    expect(result).toEqual({});
  });

  it('should return normalized headers', () => {
    const result = normalizeHeaders({
      'Content-Type': 'application/json',
      'x-api-key': '123',
    });
    expect(result).toEqual({
      'content-type': 'application/json',
      'x-api-key': '123',
    });
  });
});

describe('isXmlContentType', () => {
  it('should return true if xml mime type', () => {
    const result = isXmlContentType('application/xml');
    expect(result).toEqual(true);
  });

  it('should return true if xml mime type with suffix', () => {
    const result = isXmlContentType('application/vnd.api+xml');
    expect(result).toEqual(true);
  });

  it('should return false if not xml mime type', () => {
    const result = isXmlContentType('application/json');
    expect(result).toEqual(false);
  });
});

describe('ApiFetcher', () => {
  describe('initVerboseLogs', () => {
    it('should init verboseLogs', () => {
      const apiFetcher = new ApiFetcher({});
      apiFetcher.initVerboseLogs({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: { name: 'test' },
        headerParams: { 'x-api-key': '123' },
      });
      expect(apiFetcher.verboseLogs).toEqual({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: '{"name":"test"}',
        headerParams: { 'x-api-key': '123' },
      });
    });
  });

  describe('getVerboseLogs', () => {
    it('should get verboseLogs', () => {
      const apiFetcher = new ApiFetcher({});
      apiFetcher.verboseLogs = {
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: '{"name":"test"}',
        headerParams: { 'x-api-key': '123' },
      };
      expect(apiFetcher.getVerboseLogs()).toEqual({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: '{"name":"test"}',
        headerParams: { 'x-api-key': '123' },
      });
    });
  });

  describe('getVerboseResponseLogs', () => {
    it('should get verboseResponseLogs', () => {
      const apiFetcher = new ApiFetcher({});
      apiFetcher.verboseResponseLogs = {
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: '{"name":"test"}',
        headerParams: { 'x-api-key': '123' },
      };
      expect(apiFetcher.getVerboseResponseLogs()).toEqual({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: '{"name":"test"}',
        headerParams: { 'x-api-key': '123' },
      });
    });
  });

  describe('initVerboseResponseLogs', () => {
    it('should init verboseResponseLogs', () => {
      const apiFetcher = new ApiFetcher({});
      apiFetcher.initVerboseResponseLogs({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: { name: 'test' },
        headerParams: { 'x-api-key': '123' },
        statusCode: 200,
      });
      expect(apiFetcher.verboseResponseLogs).toEqual({
        host: 'localhost',
        path: '/pets',
        method: 'get',
        body: { name: 'test' },
        headerParams: { 'x-api-key': '123' },
        statusCode: 200,
      });
    });
  });

  describe('fetchResults', () => {
    it('should throw an error if no serverUrl', async () => {
      vi.spyOn(logger, 'error').mockImplementation(() => {});
      const apiFetcher = new ApiFetcher({});
      const ctx = {
        options: {
          logger,
        },
      } as any;
      const step = {} as any;
      const requestData = {
        serverUrl: undefined,
        path: '/pets',
        method: 'get' as OperationMethod,
        parameters: [],
        requestBody: {},
      };
      await expect(
        apiFetcher.fetchResult({ ctx, step, requestData, workflowId: 'test' })
      ).rejects.toThrow('No server url provided');
      expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('No server url provided'));
    });

    it('should mask known secrets in a form-urlencoded request body', async () => {
      const apiFetcher = new ApiFetcher({});
      const ctx = {
        options: {
          logger,
          fetch: async () =>
            new Response('{}', { headers: { 'content-type': 'application/json' } }),
          maxFetchTimeout: 1000,
        },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(['client-secret-value']),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.example.com' },
        path: '/oauth2/token',
        method: 'post' as OperationMethod,
        parameters: [
          {
            in: 'header' as const,
            name: 'content-type',
            value: 'application/x-www-form-urlencoded',
          },
        ],
        requestBody: {
          grant_type: 'client_credentials',
          client_id: 'client-id',
          client_secret: 'client-secret-value',
        },
      };

      await apiFetcher.fetchResult({ ctx, step: {} as any, requestData, workflowId: 'test' });

      expect(apiFetcher.getVerboseLogs()?.body).toMatchInlineSnapshot(
        `""grant_type=client_credentials&client_id=client-id&client_secret=********""`
      );
    });

    it('should repeat the name of an array field in a form-urlencoded request body', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.example.com' },
        path: '/orders',
        method: 'post' as OperationMethod,
        parameters: [
          {
            in: 'header' as const,
            name: 'content-type',
            value: 'application/x-www-form-urlencoded; charset=utf-8',
          },
        ],
        requestBody: { tag: ['a', 'b'], filter: { size: 'large' }, limit: 1 },
      };

      await apiFetcher.fetchResult({ ctx, step: {} as any, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.example.com/orders',
        expect.objectContaining({
          body: 'tag=a&tag=b&filter=%7B%22size%22%3A%22large%22%7D&limit=1',
        })
      );
    });

    it('should send a JSON request body when the content type has parameters', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const requestData = {
        serverUrl: { url: 'https://api.cafe.redocly.com' },
        path: '/orders',
        method: 'post' as OperationMethod,
        parameters: [
          {
            in: 'header' as const,
            name: 'content-type',
            value: 'application/json; charset=utf-8',
          },
        ],
        requestBody: { customerName: 'Mary Ann' },
      };

      await apiFetcher.fetchResult({ ctx, step: {} as Step, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.cafe.redocly.com/orders',
        expect.objectContaining({
          headers: expect.objectContaining({ 'content-type': 'application/json; charset=utf-8' }),
          body: '{"customerName":"Mary Ann"}',
        })
      );
    });

    it('should send the text of a JSON request body as it is written', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const requestData = {
        serverUrl: { url: 'https://api.cafe.redocly.com' },
        path: '/orders',
        method: 'post' as OperationMethod,
        parameters: [{ in: 'header' as const, name: 'content-type', value: 'application/json' }],
        requestBody: { orderId: Number('12345678901234567890') },
        requestBodyText: '{"orderId": 12345678901234567890}',
      };

      await apiFetcher.fetchResult({ ctx, step: {} as Step, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.cafe.redocly.com/orders',
        expect.objectContaining({ body: '{"orderId": 12345678901234567890}' })
      );
    });

    it('should send the text of an empty JSON object', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const requestData = {
        serverUrl: { url: 'https://api.cafe.redocly.com' },
        path: '/orders',
        method: 'post' as OperationMethod,
        parameters: [{ in: 'header' as const, name: 'content-type', value: 'application/json' }],
        requestBody: {},
        requestBodyText: '{}',
      };

      await apiFetcher.fetchResult({ ctx, step: {} as Step, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.cafe.redocly.com/orders',
        expect.objectContaining({ body: '{}' })
      );
    });

    it('should resolve path parameters in the host of the response verbose logs', async () => {
      const apiFetcher = new ApiFetcher({});
      const ctx = {
        options: {
          logger,
          fetch: async () =>
            new Response('{}', { headers: { 'content-type': 'application/json' } }),
          maxFetchTimeout: 1000,
        },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.cafe.redocly.com/orders/{orderId}' },
        path: '',
        method: 'get' as OperationMethod,
        parameters: [{ in: 'path' as const, name: 'orderId', value: 'ord_123' }],
        requestBody: undefined,
      };

      await apiFetcher.fetchResult({ ctx, step: {} as any, requestData, workflowId: 'test' });

      expect(apiFetcher.getVerboseResponseLogs()?.host).toBe(
        'https://api.cafe.redocly.com/orders/ord_123'
      );
    });

    it('should mask a secret path parameter in the host of the verbose logs', async () => {
      const apiFetcher = new ApiFetcher({});
      const ctx = {
        options: {
          logger,
          fetch: async () =>
            new Response('{}', { headers: { 'content-type': 'application/json' } }),
          maxFetchTimeout: 1000,
        },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(['share-token-value']),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.cafe.redocly.com/share/{token}/orders' },
        path: '',
        method: 'get' as OperationMethod,
        parameters: [{ in: 'path' as const, name: 'token', value: 'share-token-value' }],
        requestBody: undefined,
      };

      await apiFetcher.fetchResult({ ctx, step: {} as any, requestData, workflowId: 'test' });

      expect(apiFetcher.getVerboseLogs()?.host).toBe(
        'https://api.cafe.redocly.com/share/********/orders'
      );
      expect(apiFetcher.getVerboseResponseLogs()?.host).toBe(
        'https://api.cafe.redocly.com/share/********/orders'
      );
    });

    it('should encode path parameters even with allowReserved while keeping server variables raw', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: {
          logger,
          fetch,
          maxFetchTimeout: 1000,
        },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const requestData = {
        serverUrl: { url: 'https://{host}/{basePath}' },
        path: '/items/{itemId}',
        method: 'get' as OperationMethod,
        parameters: [
          { in: 'path' as const, name: 'host', value: 'api.example.com:8443' },
          { in: 'path' as const, name: 'basePath', value: 'v1/public' },
          { in: 'path' as const, name: 'itemId', value: 'a/b?c#d', allowReserved: true },
        ],
        requestBody: undefined,
      };

      await apiFetcher.fetchResult({ ctx, step: {} as Step, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledWith(
        'https://api.example.com:8443/v1/public/items/a%2Fb%3Fc%23d',
        expect.any(Object)
      );
    });

    async function fetchSetCookies(setCookies: string[], format?: string) {
      const apiFetcher = new ApiFetcher({});
      const ctx = {
        options: {
          logger,
          fetch: async () =>
            new Response('{}', {
              headers: [
                ['content-type', 'application/json'],
                ...setCookies.map((setCookie): [string, string] => ['set-cookie', setCookie]),
              ],
            }),
          maxFetchTimeout: 1000,
        },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set<string>(),
      } as unknown as TestContext;

      await apiFetcher.fetchResult({
        ctx,
        step: {} as unknown as Step,
        requestData: {
          serverUrl: { url: 'https://api.example.com' },
          path: '/login',
          method: 'post' as OperationMethod,
          parameters: [],
          requestBody: undefined,
          openapiOperation: {
            method: 'post' as OperationMethod,
            path: '/login',
            descriptionName: 'api',
            responses: {
              '200': { headers: { 'Set-Cookie': { schema: { type: 'string', format } } } },
            },
          },
        },
        workflowId: 'test',
      });

      return { apiFetcher, ctx };
    }

    it('should mask a response header described with format password', async () => {
      const { apiFetcher } = await fetchSetCookies(
        ['remember=abc123; Path=/; HttpOnly'],
        'password'
      );

      expect(apiFetcher.getVerboseResponseLogs()?.headerParams?.['set-cookie']).toBe('********');
    });

    it('should not mask a response header without format password', async () => {
      const { apiFetcher } = await fetchSetCookies(['remember=abc123; Path=/; HttpOnly']);

      expect(apiFetcher.getVerboseResponseLogs()?.headerParams?.['set-cookie']).toBe(
        'remember=abc123; Path=/; HttpOnly'
      );
    });

    it('should mask every Set-Cookie of a response, not only the last', async () => {
      const { ctx } = await fetchSetCookies(
        ['remember=abc123; Path=/', 'theme=dark; Path=/'],
        'password'
      );

      expect(ctx.secretsSet).toEqual(
        new Set(['remember=abc123; Path=/', 'abc123', 'theme=dark; Path=/', 'dark'])
      );
    });

    it('should not take the name of a Set-Cookie without a value as a secret', async () => {
      const { ctx } = await fetchSetCookies(['remember; Path=/'], 'password');

      expect(ctx.secretsSet).toEqual(new Set(['remember; Path=/']));
    });

    it('should mask a Set-Cookie value when a later request sends the cookie back', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response('{}', {
            headers: {
              'content-type': 'application/json',
              'set-cookie': 'remember=abc123; Path=/; HttpOnly',
            },
          })
        )
        .mockResolvedValueOnce(
          new Response('{}', { headers: { 'content-type': 'application/json' } })
        );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const step = {} as unknown as Step;
      const serverUrl = { url: 'https://api.example.com' };
      const openapiOperation = {
        method: 'post' as OperationMethod,
        path: '/login',
        descriptionName: 'api',
        responses: {
          '200': { headers: { 'Set-Cookie': { schema: { type: 'string', format: 'password' } } } },
        },
      };

      await apiFetcher.fetchResult({
        ctx,
        step,
        requestData: {
          serverUrl,
          path: '/login',
          method: 'post' as OperationMethod,
          parameters: [],
          requestBody: undefined,
          openapiOperation,
        },
        workflowId: 'test',
      });
      await apiFetcher.fetchResult({
        ctx,
        step,
        requestData: {
          serverUrl,
          path: '/me',
          method: 'get' as OperationMethod,
          parameters: [{ in: 'cookie' as const, name: 'remember', value: 'abc123' }],
          requestBody: undefined,
        },
        workflowId: 'test',
      });

      expect(apiFetcher.getVerboseLogs()?.headerParams?.cookie).toBe('remember=********');
    });

    it('should repeat the request with a Digest Authorization header after the challenge', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response('', {
            status: 401,
            headers: { 'www-authenticate': 'Digest realm="r", nonce="n", qop="auth"' },
          })
        )
        .mockResolvedValueOnce(
          new Response('{}', { headers: { 'content-type': 'application/json' } })
        );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        $workflows: { test: { steps: { 'get-pets': { request: {} } } } },
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as unknown as TestContext;
      const requestData = {
        serverUrl: { url: 'https://api.example.com' },
        path: '/pets',
        method: 'get' as OperationMethod,
        parameters: [],
        requestBody: {},
        digestCredentials: { username: 'user', password: 'pass' },
      };

      await apiFetcher.fetchResult({
        ctx,
        step: { stepId: 'get-pets' } as unknown as Step,
        requestData,
        workflowId: 'test',
      });

      expect(fetch).toHaveBeenCalledTimes(2);
      const [, challengeInit] = fetch.mock.calls[0];
      expect(challengeInit.headers).not.toHaveProperty('authorization');
      const [, authedInit] = fetch.mock.calls[1];
      expect(authedInit.headers.authorization).toMatch(/^Digest /);
    });
  });
});
