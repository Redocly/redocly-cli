import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';

import { PlatformApiError } from '../api/api-client.js';
import { isValidPlatformUrl } from '../api/domains.js';
import { type CredentialsStore, FileCredentialsStore } from './credentials-store.js';
import {
  type Credentials,
  type DeviceCode,
  type OpenBrowser,
  RedoclyOAuthDeviceFlow,
} from './device-flow.js';

const CREDENTIALS_SALT = '4618dbc9-8aed-4e27-aaf0-225f4603e5a4';
const CRYPTO_ALGORITHM = 'aes-256-cbc';

// Why the stored credentials cannot be used against the given platform URL.
export type AuthFailure =
  | { status: 'signed-out' }
  | { status: 'residency-mismatch'; stored: string; expected: string }
  | { status: 'invalid-platform-url' }
  | { status: 'session-expired' }
  | { status: 'offline' };

export type AuthState = { status: 'authorized'; token: string } | AuthFailure;

export class RedoclyOAuthClient {
  public readonly credentialsFolderPath: string;
  public readonly credentialsFilePath: string;
  public readonly credentialsFileName: string;

  private readonly key: Buffer;
  private readonly iv: Buffer;
  private readonly credentialsStore: CredentialsStore;
  private readonly pendingAuthStates = new Map<string, Promise<AuthState>>();

  // `fetch` replaces the package's own HTTP client for the platform requests,
  // for example to use the proxy and certificate settings of the host application.
  constructor(
    private readonly version?: string,
    credentialsStore?: CredentialsStore,
    private readonly fetch?: typeof globalThis.fetch
  ) {
    const homeDirPath = homedir();

    this.credentialsFolderPath = path.join(homeDirPath, '.redocly');
    this.credentialsFileName = 'credentials';
    this.credentialsFilePath = path.join(this.credentialsFolderPath, this.credentialsFileName);
    this.credentialsStore = credentialsStore ?? new FileCredentialsStore(this.credentialsFilePath);

    this.key = crypto
      .createHash('sha256')
      .update(`${this.credentialsFolderPath}${CREDENTIALS_SALT}`)
      .digest();
    this.iv = crypto.createHash('md5').update(this.credentialsFolderPath).digest();
  }

  public async login(
    baseUrl: string,
    onDeviceCode?: (code: DeviceCode) => void,
    openBrowser?: OpenBrowser
  ): Promise<void> {
    const deviceFlow = new RedoclyOAuthDeviceFlow(baseUrl, this.version, this.fetch);

    const credentials = await deviceFlow.run(onDeviceCode, openBrowser);
    if (!credentials) {
      throw new Error('Failed to login. No credentials received.');
    }
    await this.saveCredentials(credentials);
  }

  public async logout() {
    try {
      await this.removeCredentials();
    } catch (err) {
      // do nothing
    }
  }

  // Also `true` for a login that expired or belongs to another platform URL.
  public async hasStoredLogin(): Promise<boolean> {
    return (await this.readCredentials()) !== null;
  }

  public async isAuthorized(platformUrl: string, apiKey?: string): Promise<boolean> {
    if (apiKey) {
      const deviceFlow = new RedoclyOAuthDeviceFlow(platformUrl, this.version, this.fetch);
      return deviceFlow.verifyApiKey(apiKey);
    }

    const accessToken = await this.getAccessToken(platformUrl);

    return Boolean(accessToken);
  }

  public getAccessToken = async (platformUrl: string): Promise<string | null> => {
    const authState = await this.getAuthState(platformUrl);

    return authState.status === 'authorized' ? authState.token : null;
  };

  // Concurrent calls share one check, so a rotated refresh token is never sent twice.
  public getAuthState(platformUrl: string): Promise<AuthState> {
    let authState = this.pendingAuthStates.get(platformUrl);

    if (!authState) {
      authState = this.checkAuthState(platformUrl).finally(() =>
        this.pendingAuthStates.delete(platformUrl)
      );
      this.pendingAuthStates.set(platformUrl, authState);
    }

    return authState;
  }

  // Several processes can share the credentials, and the platform revokes all tokens of a login
  // when one refresh token is sent twice.
  // So the refresh runs under the store's lock, and a process that finds the refresh token
  // already rotated checks again with the credentials that the other process stored.
  private async checkAuthState(platformUrl: string): Promise<AuthState> {
    if (!isValidPlatformUrl(platformUrl)) {
      return { status: 'invalid-platform-url' };
    }

    const credentials = await this.readCredentials();

    if (!credentials) {
      return { status: 'signed-out' };
    }

    if (credentials.residency && credentials.residency !== platformUrl) {
      return { status: 'residency-mismatch', stored: credentials.residency, expected: platformUrl };
    }

    const deviceFlow = new RedoclyOAuthDeviceFlow(platformUrl, this.version, this.fetch);
    const tokenStatus = await deviceFlow.getTokenStatus(credentials.access_token);

    if (tokenStatus === 'valid') {
      return { status: 'authorized', token: credentials.access_token };
    }

    if (tokenStatus === 'unreachable') {
      return { status: 'offline' };
    }

    const refresh = () => this.refreshCredentials(deviceFlow, credentials.refresh_token);
    const authState = await (this.credentialsStore.withLock?.(refresh) ?? refresh());

    return authState === 'rotated-elsewhere' ? this.checkAuthState(platformUrl) : authState;
  }

  private async refreshCredentials(
    deviceFlow: RedoclyOAuthDeviceFlow,
    refreshToken: string
  ): Promise<AuthState | 'rotated-elsewhere'> {
    // Inside the lock, a process that waited reads the token that the lock holder stored, so it
    // never sends the refresh token that the holder already used.
    if ((await this.readCredentials())?.refresh_token !== refreshToken) {
      return 'rotated-elsewhere';
    }

    let newCredentials: Credentials;
    try {
      newCredentials = await deviceFlow.refreshToken(refreshToken);
    } catch (error) {
      if (!(error instanceof PlatformApiError) || error.status >= 500) {
        return { status: 'offline' };
      }

      return { status: 'session-expired' };
    }

    await this.saveCredentials(newCredentials).catch(() => {
      // The new token works for this call even when it cannot be stored.
    });

    return { status: 'authorized', token: newCredentials.access_token };
  }

  private async saveCredentials(credentials: Credentials): Promise<void> {
    try {
      const encryptedCredentials = this.encryptCredentials(credentials);
      await this.credentialsStore.write(encryptedCredentials);
    } catch (error) {
      throw new Error(
        `Failed to save credentials: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async readCredentials(): Promise<Credentials | null> {
    try {
      const encryptedCredentials = await this.credentialsStore.read();
      return encryptedCredentials ? this.decryptCredentials(encryptedCredentials) : null;
    } catch {
      return null;
    }
  }

  private async removeCredentials(): Promise<void> {
    await this.credentialsStore.delete();
  }

  private encryptCredentials(credentials: Credentials): string {
    const cipher = crypto.createCipheriv(CRYPTO_ALGORITHM, this.key, this.iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(credentials), 'utf8'),
      cipher.final(),
    ]);

    return encrypted.toString('hex');
  }

  private decryptCredentials(encryptedCredentials: string): Credentials {
    const decipher = crypto.createDecipheriv(CRYPTO_ALGORITHM, this.key, this.iv);
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedCredentials, 'hex')),
      decipher.final(),
    ]);

    return JSON.parse(decrypted.toString('utf8'));
  }
}
