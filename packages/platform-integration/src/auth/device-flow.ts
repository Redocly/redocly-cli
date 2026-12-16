import * as childProcess from 'node:child_process';

import { PlatformApiClient, PlatformApiError } from '../api/api-client.js';
import { DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';

export type Credentials = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  residency?: string; // injected by RedoclyOAuthDeviceFlow to preserve credentials with custom residency
  token_type?: string; // from login response
};

// What the user needs to authorize the device: the page to open and the code to enter there.
export type DeviceCode = {
  verificationUri: string;
  verificationUriComplete: string;
  userCode: string;
};

export class RedoclyOAuthDeviceFlow {
  private apiClient: PlatformApiClient;
  private clientName = 'redocly-cli';

  // `fetch` replaces the package's own HTTP client, see `RedoclyOAuthClient`.
  constructor(
    private baseUrl: string,
    version?: string,
    fetch?: typeof globalThis.fetch,
    anonymousId?: string
  ) {
    this.apiClient = new PlatformApiClient('login', version, fetch, anonymousId);
  }

  // `onDeviceCode` gets the URL and code to show the user before the browser opens and polling starts.
  // `openBrowser` replaces the default browser launcher, for example in an editor extension.
  // The login stops when it resolves to `false`.
  async run(onDeviceCode?: (code: DeviceCode) => void, openBrowser?: OpenBrowser) {
    const code = await this.getDeviceCode();

    onDeviceCode?.({
      verificationUri: code.verificationUri,
      verificationUriComplete: code.verificationUriComplete,
      userCode: code.userCode,
    });

    if (!(await this.openBrowser(code.verificationUriComplete, openBrowser))) {
      throw new Error('Failed to open the login page.');
    }

    const accessToken = await this.pollingAccessToken(
      code.deviceCode,
      code.interval,
      code.expiresIn
    );

    return this.withResidency(accessToken);
  }

  private async openBrowser(url: string, open: OpenBrowser = spawnBrowser) {
    // The residency URL is configurable, so the response is untrusted: open only http(s) URLs.
    if (!/^https?:\/\//.test(url)) {
      return true;
    }

    return open(url);
  }

  // `expired` when the platform answers 401 or returns a session without a user.
  // Any other failure is `unreachable`.
  async getTokenStatus(accessToken: string): Promise<'valid' | 'expired' | 'unreachable'> {
    try {
      const response = await this.fetchApi('/session', 'GET', undefined, {
        Cookie: `accessToken=${accessToken};`,
      });

      if (response.status === 401) {
        return 'expired';
      }

      if (!response.ok) {
        return 'unreachable';
      }

      const session = await response.json();
      return session.user ? 'valid' : 'expired';
    } catch {
      return 'unreachable';
    }
  }

  async verifyApiKey(apiKey: string) {
    try {
      const response = await this.sendRequest('/api-keys-verify', 'POST', {
        apiKey,
      });
      return !!response.success;
    } catch {
      return false;
    }
  }

  // Throws `PlatformApiError` with the HTTP status when the platform rejects the refresh token.
  async refreshToken(refreshToken?: string) {
    const httpResponse = await this.fetchApi(`/device-rotate-token`, 'POST', {
      grant_type: 'refresh_token',
      client_name: this.clientName,
      refresh_token: refreshToken,
    });

    if (!httpResponse.ok) {
      throw new PlatformApiError('Failed to refresh token', httpResponse.status);
    }

    const response = await httpResponse.json();

    if (!response.access_token) {
      throw new Error('Failed to refresh token');
    }

    return this.withResidency({
      access_token: response.access_token,
      refresh_token: response.refresh_token,
      expires_in: response.expires_in,
    });
  }

  private async pollingAccessToken(
    deviceCode: string,
    interval: number,
    expiresIn: number
  ): Promise<Credentials> {
    return new Promise((resolve, reject) => {
      const intervalId = setInterval(async () => {
        let response;
        try {
          response = await this.getAccessToken(deviceCode);
        } catch {
          // The next interval polls again. The login timeout stops the polls.
          return;
        }
        if (response.access_token) {
          clearInterval(intervalId);
          clearTimeout(timeoutId);
          resolve(response);
        }
        if (response.error && response.error !== 'authorization_pending') {
          clearInterval(intervalId);
          clearTimeout(timeoutId);
          reject(new Error(response.error_description));
        }
      }, interval * 1000);

      const timeoutId = setTimeout(async () => {
        clearInterval(intervalId);
        clearTimeout(timeoutId);
        reject(new Error('Authorization has expired. Please try again.'));
      }, expiresIn * 1000);
    });
  }

  private async getAccessToken(deviceCode: string) {
    return await this.sendRequest('/device-token', 'POST', {
      client_name: this.clientName,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
  }

  private async getDeviceCode() {
    const {
      device_code: deviceCode,
      user_code: userCode,
      verification_uri: verificationUri,
      verification_uri_complete: verificationUriComplete,
      interval = 10,
      expires_in: expiresIn = 300,
    } = await this.sendRequest('/device-authorize', 'POST', {
      client_name: this.clientName,
    });

    return {
      deviceCode,
      userCode,
      verificationUri,
      verificationUriComplete,
      interval,
      expiresIn,
    };
  }

  private async sendRequest(
    path: string,
    method: string = 'GET',
    body: Record<string, unknown> | undefined = undefined,
    headers: Record<string, string> = {}
  ) {
    const response = await this.fetchApi(path, method, body, headers);
    if (response.status === 204) {
      return { success: true };
    }
    return await response.json();
  }

  private fetchApi(
    path: string,
    method: string,
    body: Record<string, unknown> | undefined,
    headers: Record<string, string> = {}
  ): Promise<Response> {
    return this.apiClient.request(`${this.baseUrl}/api${path}`, {
      body: body ? JSON.stringify(body) : body,
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      timeout: DEFAULT_FETCH_TIMEOUT,
    });
  }

  private withResidency(credentials: Credentials): Credentials {
    return {
      ...credentials,
      residency: this.baseUrl,
    };
  }
}

// Resolves to `false` when the page could not be opened.
export type OpenBrowser = (url: string) => boolean | Promise<boolean>;

// Passes the URL as an argument, never through a shell.
// Returns `true` because the launcher's failure is only known after it starts.
function spawnBrowser(url: string) {
  const [command, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];

  childProcess
    .spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => {
      // silently fail if browser cannot be opened
    })
    .unref();

  return true;
}
