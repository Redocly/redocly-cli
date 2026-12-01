import type { ResolvedSecurity } from '@redocly/openapi-core';
import { describe, it, expect } from 'vitest';

import type { TestContext } from '../../../types.js';
import { getSecurityParameter } from '../../context-parser/get-security-parameters.js';

describe('getSecurityParameter', () => {
  const ctx = {
    secretsSet: new Set(),
  } as TestContext;

  it('should return security parameters for API Key Auth', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'apiKey',
          in: 'query',
          name: 'api_key',
        },
        values: {
          apiKey: '12345678-ABCD-90EF-GHIJ-1234567890KL',
        },
      },
      ctx
    );

    expect(result).toEqual({
      in: 'query',
      name: 'api_key',
      value: '12345678-ABCD-90EF-GHIJ-1234567890KL',
    });
  });

  it('should return security parameters for Basic Auth', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'http',
          scheme: 'basic',
        },
        values: {
          username: 'username',
          password: 'password',
        },
      },
      ctx
    );

    expect(result).toEqual({
      in: 'header',
      name: 'Authorization',
      value: `Basic dXNlcm5hbWU6cGFzc3dvcmQ=`,
    });
  });

  it('should return security parameters for Bearer Auth', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        values: {
          token:
            'eyJhbGciOiJIUzI1NiJ9.eyJuYW1lIjoiSm9obiBEb2UifQ.LlTGHPZRXbci-y349jXXN0byQniQQqwKGybzQCFIgY0',
        },
      },
      ctx
    );

    expect(result).toEqual({
      in: 'header',
      name: 'Authorization',
      value:
        'Bearer eyJhbGciOiJIUzI1NiJ9.eyJuYW1lIjoiSm9obiBEb2UifQ.LlTGHPZRXbci-y349jXXN0byQniQQqwKGybzQCFIgY0',
    });
  });

  it('should return security parameters for OpenID Auth', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'openIdConnect',
          openIdConnectUrl: 'https://example.com',
        },
        values: {
          accessToken: 'openid-token',
        },
      },
      ctx
    );

    expect(result).toEqual({
      in: 'header',
      name: 'Authorization',
      value: 'Bearer openid-token',
    });
  });

  it('should return security parameters for OAuth2 Auth', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'oauth2',
          flows: {
            authorizationCode: {
              authorizationUrl: 'https://example.com/authorize',
              tokenUrl: 'https://example.com/token',
              scopes: {
                read: 'Read access',
                write: 'Write access',
              },
            },
          },
        },
        values: {
          accessToken: 'oauth2-token',
        },
      },
      ctx
    );

    expect(result).toEqual({
      in: 'header',
      name: 'Authorization',
      value: 'Bearer oauth2-token',
    });
  });

  it('should return undefined for unknown security scheme', () => {
    const result = getSecurityParameter(
      {
        scheme: {
          type: 'mutualTLS',
        },
        values: {},
      },
      ctx
    );

    expect(result).toBeUndefined();
  });

  it.each([
    { scheme: { type: 'apiKey', in: 'header', name: 'X-API-KEY' }, values: { apiKey: 1234567890 } },
    { scheme: { type: 'http', scheme: 'bearer' }, values: { token: 1234567890 } },
    { scheme: { type: 'openIdConnect' }, values: { accessToken: 1234567890 } },
    { scheme: { type: 'oauth2' }, values: { accessToken: 1234567890 } },
  ])(
    'should send and record a numeric value of the $scheme.type scheme as a string',
    (security) => {
      const localCtx = { secretsSet: new Set() } as TestContext;

      // the values are typed as strings, but YAML can give a number
      const parameter = getSecurityParameter(security as unknown as ResolvedSecurity, localCtx);

      expect(parameter?.value).toBeTypeOf('string');
      expect(localCtx.secretsSet).toEqual(new Set(['1234567890']));
    }
  );
});
