import {
  findPotentiallySecretObjectFields,
  containsSecret,
  maskSecrets,
  conditionallyMaskSecrets,
} from '../../logger-output/mask-secrets.js';

describe('findPotentiallySecretObjectFields', () => {
  it('should find potentially secret object fields', () => {
    const obj = {
      token: 'token123456',
      accessToken: 'accessToken789',
      idToken: 'idToken012',
      password: 'password345',
      access_token: 'access_token678',
      id_token: 'id_token901',
      accessToken2: 'accessToken234',
      idToken2: 'idToken567',
      client_secret: 'some_client_secret',
      access_token2: 'access_token123',
      id_token2: 'id_token456',
      name: 'John Doe',
      age: 30,
      isAdmin: true,
      address: {
        street: '123 Main St',
        city: 'Anytown',
        zip: '12345',
        personal: {
          favoritePassword: 'favoritePassword123',
          password: 'password123',
          color: 'red',
        },
      },
      'set-cookie':
        'accessToken=34567890; Max-Age=3600; password=somesecret111 Path=/; Expires=Wed, 20 Aug 2025 16:16:44 GMT; HttpOnly; SameSite=Strict',
      'set-cookie2': 'accessToken=34567890w',
    };

    const result = findPotentiallySecretObjectFields(obj);
    expect(result).toEqual([
      'token123456',
      'password345',
      'access_token678',
      'id_token901',
      'some_client_secret',
      'password123',
      '34567890',
      'somesecret111',
      '34567890w',
    ]);
  });
});

describe('containsSecret', () => {
  it('should return true if the value contains a secret', () => {
    const result = containsSecret('token123456', new Set(['token123456']));
    expect(result).toBe(true);
  });

  it('should return false if the value does not contain a secret', () => {
    const result = containsSecret('token123456', new Set(['token123456']));
    expect(result).toBe(true);
  });

  it('should return true if the value contains a secret in different casing', () => {
    const result = containsSecret('token123456', new Set(['token123456']));
    expect(result).toBe(true);
  });
});

describe('maskSecrets', () => {
  it('should mask secrets', () => {
    const result = maskSecrets('token123456', new Set(['token123456']));
    expect(result).toEqual('********');
  });

  it('should mask a secret that is JSON-escaped and then form-encoded', () => {
    const secret = 'quo"te\\back';
    const body = new URLSearchParams({ filter: JSON.stringify({ secret }) }).toString();
    const result = maskSecrets(body, new Set([secret]));
    expect(result).toEqual('filter=%7B%22secret%22%3A%22********%22%7D');
  });

  it('should mask secrets in different casing', () => {
    const result = maskSecrets('token123456', new Set(['token123456']));
    expect(result).toEqual('********');
  });

  it('should mask secrets in nested object', () => {
    const result = maskSecrets(
      { token: 'token123456', nested: { password: 'password123456' } },
      new Set(['token123456'])
    );
    expect(result).toEqual({
      nested: {
        password: 'password123456',
      },
      token: '********',
    });
  });

  it('should mask secrets in array', () => {
    const result = maskSecrets(['token123456', 'password123456'], new Set(['token123456']));
    expect(result).toEqual(['********', 'password123456']);
  });

  it('should mask secrets in string', () => {
    const result = maskSecrets('Bearer token123456', new Set(['token123456']));
    expect(result).toEqual('Bearer ********');
  });

  it('should mask a URL-encoded occurrence of a secret', () => {
    const result = maskSecrets('password=p%40ss+word', new Set(['p@ss word']));
    expect(result).toEqual('password=********');
  });

  it('should mask a secret as a parameter value encodes it', () => {
    const result = maskSecrets(
      '/hooks/p%20ss%2Aw%2Fd%3F and /hooks/p%20ss*w%2Fd%3F and /hooks?url=p%20ss*w/d?',
      new Set(['p ss*w/d?'])
    );
    expect(result).toEqual('/hooks/******** and /hooks/******** and /hooks?url=********');
  });

  it('should mask a JSON-escaped occurrence of a secret', () => {
    const result = maskSecrets(JSON.stringify({ password: 'pa"ss' }), new Set(['pa"ss']));
    expect(result).toEqual('{"password":"********"}');
  });

  it('should mask every occurrence of a secret within one value', () => {
    const result = maskSecrets(
      { body: '{"password":"hunter2","confirmPassword":"hunter2"}' },
      new Set(['hunter2'])
    );
    expect(result).toEqual({ body: '{"password":"********","confirmPassword":"********"}' });
  });

  it('should mask secrets everywhere in a HAR capture', () => {
    const har = {
      log: {
        entries: [
          {
            request: {
              headers: [{ name: 'authorization', value: 'Bearer hunter2' }],
              postData: {
                mimeType: 'application/x-www-form-urlencoded',
                text: 'password=p%40ss+word',
              },
            },
            response: {
              content: { mimeType: 'application/json', text: '{"token":"hunter2"}' },
            },
          },
        ],
      },
    };

    const result = maskSecrets(har, new Set(['hunter2', 'p@ss word']));

    expect(result.log.entries[0].request.headers[0].value).toBe('Bearer ********');
    expect(result.log.entries[0].request.postData.text).toBe('password=********');
    expect(result.log.entries[0].response.content.text).toBe('{"token":"********"}');
  });

  it('should mask a longer secret that starts with a shorter one', () => {
    const result = maskSecrets('Bearer passphrase123', new Set(['pass', 'passphrase123']));
    expect(result).toEqual('Bearer ********');
  });

  it('should ignore a whitespace-only secret', () => {
    const result = maskSecrets('filter=a+b', new Set([' ']));
    expect(result).toEqual('filter=a+b');
  });

  it('should mask a secret containing a lone surrogate', () => {
    const secret = `tok${String.fromCharCode(0xd800)}en`;
    const result = maskSecrets({ access_token: secret }, new Set([secret]));
    expect(result).toEqual({ access_token: '********' });
  });

  it('should preserve ArrayBuffer objects without breaking them', () => {
    const originalArrayBuffer = new ArrayBuffer(8);
    const originalData = new Uint8Array(originalArrayBuffer);
    originalData.set([1, 2, 3, 4, 5, 6, 7, 8]);

    const objWithArrayBuffer = {
      binaryData: originalArrayBuffer,
      token: 'secret123',
      nested: {
        anotherBinary: originalArrayBuffer,
        password: 'password456',
      },
    };

    const result = maskSecrets(objWithArrayBuffer, new Set(['secret123', 'password456']));

    expect(result.binaryData).toBe(originalArrayBuffer);
    expect(result.nested.anotherBinary).toBe(originalArrayBuffer);

    const resultData = new Uint8Array(result.binaryData);
    expect(resultData).toEqual(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));

    expect(result.token).toBe('********');
    expect(result.nested.password).toBe('********');
  });
});

describe('conditionallyMaskSecrets', () => {
  it('should mask secrets if noSecretsMasking is false', () => {
    const result = conditionallyMaskSecrets({
      value: 'token123456',
      noSecretsMasking: false,
      secretsSet: new Set(['token123456']),
    });
    expect(result).toEqual('********');
  });

  it('should preserve secrets if noSecretsMasking is true', () => {
    const result = conditionallyMaskSecrets({
      value: 'token123456',
      noSecretsMasking: true,
      secretsSet: new Set(['token123456']),
    });
    expect(result).toEqual('token123456');
  });
});
