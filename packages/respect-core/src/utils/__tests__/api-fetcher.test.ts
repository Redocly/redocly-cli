import { logger } from '@redocly/openapi-core';

import type { OperationMethod } from '../../types.js';
import {
  normalizeHeaders,
  isJsonContentType,
  isXmlContentType,
  ApiFetcher,
} from '../api-fetcher.js';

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

describe('isJsonContentType', () => {
  it('should return true if json content type', () => {
    const result = isJsonContentType('application/json');
    expect(result).toEqual(true);
  });

  it('should return true if json mime type with suffix', () => {
    const result = isJsonContentType('application/vnd.api+json');
    expect(result).toEqual(true);
  });

  it('should return false if not json content type', () => {
    const result = isJsonContentType('application/xml');
    expect(result).toEqual(false);
  });

  it('should return true if json content type with numbers', () => {
    const result = isJsonContentType('application/ast.some.test.value-3v3.info+json');
    expect(result).toEqual(true);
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

    it('should not use digest auth when digestCredentials are not resolved', async () => {
      const apiFetcher = new ApiFetcher({});
      const fetch = vi.fn(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } })
      );
      const ctx = {
        options: { logger, fetch, maxFetchTimeout: 1000 },
        workflows: [{ workflowId: 'test' }],
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.example.com' },
        path: '/pets',
        method: 'get' as OperationMethod,
        parameters: [{ in: 'header' as const, name: 'Authorization', value: 'Token abc' }],
        requestBody: {},
      };

      await apiFetcher.fetchResult({ ctx, step: {} as any, requestData, workflowId: 'test' });

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.example.com/pets',
        expect.objectContaining({
          headers: expect.objectContaining({ authorization: 'Token abc' }),
        })
      );
    });

    it('should send the digest challenge without an earlier Authorization header', async () => {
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
        workflows: [{ workflowId: 'test' }],
        $workflows: { test: { steps: { s: { request: {} } } } },
        noSecretsMasking: false,
        secretsSet: new Set(),
      } as any;
      const requestData = {
        serverUrl: { url: 'https://api.example.com' },
        path: '/pets',
        method: 'get' as OperationMethod,
        parameters: [{ in: 'header' as const, name: 'Authorization', value: 'Bearer earlier' }],
        requestBody: {},
        digestCredentials: { username: 'user', password: 'pass' },
      };

      await apiFetcher.fetchResult({
        ctx,
        step: { stepId: 's' } as any,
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
