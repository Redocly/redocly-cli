import { logger } from '@redocly/openapi-core';
import { RedoclyOAuthClient, type DeviceCode } from '@redocly/platform-integration';

import { handleLogin } from '../login.js';

vi.mock('@redocly/platform-integration', async () => {
  const actual = await vi.importActual('@redocly/platform-integration');
  return { ...actual, RedoclyOAuthClient: vi.fn() };
});

describe('handleLogin()', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prints the device code instructions and the login confirmation', async () => {
    // In CI the anonymous ID is not read from or written to the home folder.
    vi.stubEnv('CI', 'true');
    const login = vi.fn(async (_url: string, onDeviceCode?: (code: DeviceCode) => void) => {
      onDeviceCode?.({
        verificationUri: 'https://app.redocly.test/device',
        verificationUriComplete: 'https://app.redocly.test/device?code=ABCD-EFGH',
        userCode: 'ABCD-EFGH',
      });
    });
    vi.mocked(RedoclyOAuthClient).mockImplementation(function (this: any): any {
      this.login = login;
      this.credentialsFilePath = '/home/user/.redocly/credentials';
    });

    await handleLogin({ argv: {}, config: { resolvedConfig: {} } as any, version: '1.2.3' });

    expect(login).toHaveBeenCalledWith(
      'https://app.cloud.redocly.com',
      expect.any(Function),
      undefined,
      expect.stringMatching(/^ann_/)
    );
    const stdoutWrite = vi.mocked(process.stdout.write);
    const output = stdoutWrite.mock.calls.map(([text]) => String(text)).join('');
    expect(output).toContain('https://app.redocly.test/device');
    expect(output).toContain('ABCD-EFGH');
    expect(output).toContain('✅ Logged in');
  });

  it('prints the reason on its own line when a verbose login fails', async () => {
    const login = vi.fn().mockRejectedValue(new Error('The user denied access.'));
    vi.mocked(RedoclyOAuthClient).mockImplementation(function (this: any): any {
      this.login = login;
      this.credentialsFilePath = '/home/user/.redocly/credentials';
    });
    const loggerError = vi.spyOn(logger, 'error');

    await expect(
      handleLogin({
        argv: { verbose: true },
        config: { resolvedConfig: {} } as any,
        version: '1.2.3',
      })
    ).rejects.toThrow('Login failed.');

    expect(loggerError).toHaveBeenLastCalledWith(
      expect.stringMatching(/^Error: The user denied access\.\n[\s\S]*\n$/)
    );
  });
});
