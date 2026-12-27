import { logger } from '@redocly/openapi-core';
import { getPlatformUrl, RedoclyOAuthClient } from '@redocly/platform-integration';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { handleLoginAndFetchToken } from '../login-handler.js';

vi.mock('@redocly/platform-integration', () => ({
  RedoclyOAuthClient: vi.fn(),
  getPlatformUrl: vi.fn(() => 'https://www.test.com'),
}));

const version = '1.2.3';
const projectUrl = 'https://app.cloud.eu.redocly.com/org/test-org/project/test-project';

describe('handleLoginAndFetchToken', () => {
  const mockConfig = {
    resolvedConfig: {
      residency: 'us',
    },
  } as any;

  let mockOAuthClient: any;

  beforeEach(() => {
    mockOAuthClient = {
      getAccessToken: vi.fn(),
      login: vi.fn(),
    };
    vi.mocked(RedoclyOAuthClient).mockImplementation(function () {
      return mockOAuthClient;
    });
    vi.spyOn(logger, 'info').mockImplementation(() => {});
    vi.spyOn(logger, 'warn').mockImplementation(() => {});
    vi.spyOn(logger, 'error').mockImplementation(() => {});
  });

  it('should return existing access token when available', async () => {
    const testToken = 'existing-token';
    mockOAuthClient.getAccessToken.mockResolvedValue(testToken);

    const result = await handleLoginAndFetchToken(mockConfig, projectUrl, version, false);

    expect(result).toBe(testToken);
    expect(mockOAuthClient.getAccessToken).toHaveBeenCalledTimes(1);
    expect(mockOAuthClient.login).not.toHaveBeenCalled();
  });

  it('should log info when verbose is enabled and token exists', async () => {
    const testToken = 'existing-token';
    mockOAuthClient.getAccessToken.mockResolvedValue(testToken);

    await handleLoginAndFetchToken(mockConfig, projectUrl, version, true);

    expect(logger.info).toHaveBeenCalledWith('Using existing access token.\n');
  });

  it('should attempt login when no access token is found', async () => {
    const newToken = 'new-token';
    mockOAuthClient.getAccessToken.mockResolvedValueOnce(null).mockResolvedValueOnce(newToken);
    mockOAuthClient.login.mockResolvedValue(undefined);

    const result = await handleLoginAndFetchToken(mockConfig, projectUrl, version, false);

    expect(result).toBe(newToken);
    expect(mockOAuthClient.login).toHaveBeenCalled();
    expect(mockOAuthClient.getAccessToken).toHaveBeenCalledTimes(2);
  });

  it('should log warning when verbose is enabled and no token found', async () => {
    const newToken = 'new-token';
    mockOAuthClient.getAccessToken.mockResolvedValueOnce(null).mockResolvedValueOnce(newToken);
    mockOAuthClient.login.mockResolvedValue(undefined);

    await handleLoginAndFetchToken(mockConfig, projectUrl, version, true);

    expect(logger.warn).toHaveBeenCalledWith(
      'No valid access token found or refresh token expired. Attempting login...\n'
    );
  });

  it('should handle login failure and exit with error', async () => {
    const loginError = new Error('Login failed');
    mockOAuthClient.getAccessToken.mockResolvedValue(null);
    mockOAuthClient.login.mockRejectedValue(loginError);

    await expect(handleLoginAndFetchToken(mockConfig, projectUrl, version, false)).rejects.toThrow(
      'Login failed. Please try again or check your connection'
    );
  });

  it('should log error details when verbose is enabled and login fails', async () => {
    const loginError = new Error('Network error');
    mockOAuthClient.getAccessToken.mockResolvedValue(null);
    mockOAuthClient.login.mockRejectedValue(loginError);

    await expect(handleLoginAndFetchToken(mockConfig, projectUrl, version, true)).rejects.toThrow(
      'Login failed. Please try again or check your connection'
    );

    expect(logger.error).toHaveBeenCalledWith('❌ Login failed.\n');
    expect(logger.error).toHaveBeenCalledWith('Error details: Network error\n');
  });

  it('logs in to the platform of the configured residency', async () => {
    mockOAuthClient.getAccessToken.mockResolvedValue('token');

    await handleLoginAndFetchToken(mockConfig, projectUrl, version);

    expect(getPlatformUrl).toHaveBeenCalledWith(mockConfig, 'us');
  });

  it('logs in to the platform of the project URL when no residency is configured', async () => {
    const config = { resolvedConfig: {} } as any;
    mockOAuthClient.getAccessToken.mockResolvedValue('token');

    await handleLoginAndFetchToken(config, projectUrl, version);

    expect(getPlatformUrl).toHaveBeenCalledWith(config, projectUrl);
  });
});
