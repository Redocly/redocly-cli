import { fetchRemoteScorecardAndPlugins } from '../fetch-scorecard.js';

describe('fetchRemoteScorecardAndPlugins', () => {
  const mockFetch = vi.fn();
  const validProjectUrl = 'https://app.valid-url.com/org/test-org/project/test-project';
  const testToken = 'test-token';

  beforeEach(() => {
    global.fetch = mockFetch;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.REDOCLY_AUTHORIZATION;
  });

  it('should report each fetch step to onDebug', async () => {
    mockFetch
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          id: 'project-123',
          slug: 'test-project',
          config: { scorecard: { levels: [] } },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({ status: 404, text: async () => '' });
    const onDebug = vi.fn();

    await fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken, onDebug });

    expect(onDebug.mock.calls.map(([message]) => message)).toEqual([
      'Project fetch response status: 200',
      'Successfully received project configuration.',
      'Fetching plugins from: https://example.com/plugins.js',
      'Plugins fetch response status: 404',
      'Failed to fetch plugins',
    ]);
  });

  it('should report an authentication failure to onDebug before failing', async () => {
    mockFetch.mockResolvedValueOnce({ status: 401, json: async () => ({}) });
    const onDebug = vi.fn();

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken, onDebug })
    ).rejects.toThrow('Unauthorized access to project: test-project');
    expect(onDebug.mock.calls.map(([message]) => message)).toEqual([
      'Project fetch response status: 401',
      'Authentication failed with status 401.',
      'Check that your credentials are valid and have the necessary permissions.',
    ]);
  });

  it('should handle invalid URL format', async () => {
    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: 'not-a-valid-url', auth: testToken })
    ).rejects.toThrow('Invalid URL');
  });

  it('should throw error when project URL pattern does not match', async () => {
    await expect(
      fetchRemoteScorecardAndPlugins({
        projectUrl: 'https://example.com/invalid/path',
        auth: testToken,
      })
    ).rejects.toThrow('Invalid project URL format');
  });

  it('should throw error when project is not found (404)', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 404,
    });

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toThrow('Failed to fetch project');
  });

  it('should throw error when unauthorized (401)', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 401,
    });

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toThrow('Unauthorized access to project');
  });

  it('should throw error when forbidden (403)', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 403,
    });

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toThrow('Unauthorized access to project');
  });

  it('should throw error when project has no scorecard config', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id: 'project-123',
        slug: 'test-project',
        config: {},
      }),
    });

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toThrow('No scorecard configuration found');
  });

  it('should return scorecard config without plugins when pluginsUrl is null', async () => {
    const mockScorecard = {
      levels: [{ name: 'Gold', rules: {} }],
    };

    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id: 'project-123',
        slug: 'test-project',
        config: {
          scorecard: mockScorecard,
        },
        pluginsUrl: null,
      }),
    });

    const result = await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: testToken,
    });

    expect(result).toEqual({
      scorecard: mockScorecard,
      plugins: undefined,
      pluginsUrl: undefined,
    });
  });

  it('should return scorecard config with plugins when pluginsUrl is set', async () => {
    const mockScorecard = {
      levels: [{ name: 'Gold', rules: {} }],
    };
    const mockPluginsCode = 'export default [() => ({ id: "test-plugin" })]';

    mockFetch
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          id: 'project-123',
          slug: 'test-project',
          config: { scorecard: mockScorecard },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({
        status: 200,
        text: async () => mockPluginsCode,
      });

    const result = await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: testToken,
    });

    expect(result).toEqual({
      scorecard: mockScorecard,
      plugins: mockPluginsCode,
      pluginsUrl: 'https://example.com/plugins.js',
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('should return scorecard without plugins when plugin fetch fails', async () => {
    const mockScorecard = {
      levels: [{ name: 'Gold', rules: {} }],
    };

    mockFetch
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          id: 'project-123',
          slug: 'test-project',
          config: { scorecard: mockScorecard },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({
        status: 404,
      });

    const result = await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: testToken,
    });

    expect(result).toEqual({
      scorecard: mockScorecard,
      plugins: undefined,
      pluginsUrl: 'https://example.com/plugins.js',
    });
  });

  it('should ask the project request for the config and the plugins URL', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({ config: { scorecard: { levels: [] } }, pluginsUrl: null }),
    });

    await fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken });

    expect(mockFetch.mock.calls.map(([url]) => String(url))).toEqual([
      'https://app.valid-url.com/api/orgs/test-org/projects/test-project?include=config&include=pluginsUrl',
    ]);
  });

  it('should send the client name with the project request only', async () => {
    mockFetch
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          config: { scorecard: { levels: [] } },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({ status: 200, text: async () => '' });

    await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: testToken,
      client: 'redocly-cli/2.0.0',
    });

    expect(mockFetch.mock.calls.map(([, init]) => init.headers)).toEqual([
      { Cookie: `accessToken=${testToken}`, 'x-redocly-client': 'redocly-cli/2.0.0' },
      undefined,
    ]);
  });

  it('should use correct auth headers with access token', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id: 'project-123',
        config: { scorecard: { levels: [] } },
      }),
    });

    await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: testToken,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: { Cookie: `accessToken=${testToken}` },
      })
    );
  });

  it('should use correct auth headers with API key', async () => {
    const apiKey = 'test-api-key';
    process.env.REDOCLY_AUTHORIZATION = apiKey;

    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id: 'project-123',
        config: { scorecard: { levels: [] } },
      }),
    });

    await fetchRemoteScorecardAndPlugins({
      projectUrl: validProjectUrl,
      auth: apiKey,
      isApiKey: true,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: { Authorization: `Bearer ${apiKey}` },
      })
    );
  });

  it.each([
    ['forbidden', { status: 403 }],
    ['not-found', { status: 404 }],
    ['unreachable', { status: 503 }],
    ['not-configured', { status: 200, json: async () => ({ id: 'project-123', config: {} }) }],
  ])('should report the %s reason', async (reason, response) => {
    mockFetch.mockResolvedValueOnce(response);

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toMatchObject({ reason });
  });

  it('should ask to publish a project without a production build', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({ id: 'project-123', config: null, pluginsUrl: null }),
    });

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toMatchObject({
      reason: 'not-configured',
      message: 'The project has no production build yet. Publish the project and try again.',
    });
  });

  it('should report a network error as unreachable', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(
      fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
    ).rejects.toMatchObject({ reason: 'unreachable', message: 'fetch failed' });
  });

  it('should send the project and plugins requests with a timeout', async () => {
    mockFetch
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          config: { scorecard: { levels: [] } },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({ status: 200, text: async () => '' });

    await fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    for (const [, init] of mockFetch.mock.calls) {
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  describe('when the plugins server is slow', () => {
    const projectResponse = {
      status: 200,
      json: async () => ({
        config: { scorecard: { levels: [] } },
        pluginsUrl: 'https://example.com/plugins.js',
      }),
    };
    const timeoutError = new DOMException(
      'The operation was aborted due to timeout',
      'TimeoutError'
    );

    it('gives the plugins download a longer limit than the project request', async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      mockFetch
        .mockResolvedValueOnce(projectResponse)
        .mockResolvedValueOnce({ status: 200, text: async () => '' });

      await fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken });

      expect(timeout.mock.calls).toEqual([[6000], [30000]]);
      timeout.mockRestore();
    });

    it('returns the scorecard without plugins when the headers time out', async () => {
      mockFetch.mockResolvedValueOnce(projectResponse).mockRejectedValueOnce(timeoutError);

      await expect(
        fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
      ).resolves.toMatchObject({ scorecard: { levels: [] }, plugins: undefined });
    });

    it('returns the scorecard without plugins when the body times out', async () => {
      mockFetch.mockResolvedValueOnce(projectResponse).mockResolvedValueOnce({
        status: 200,
        text: () => Promise.reject(timeoutError),
      });

      await expect(
        fetchRemoteScorecardAndPlugins({ projectUrl: validProjectUrl, auth: testToken })
      ).resolves.toMatchObject({ scorecard: { levels: [] }, plugins: undefined });
    });
  });

  it('sends both requests through the fetch of the caller', async () => {
    const callerFetch = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        json: async () => ({
          config: { scorecard: { levels: [] } },
          pluginsUrl: 'https://example.com/plugins.js',
        }),
      })
      .mockResolvedValueOnce({ status: 200, text: async () => 'plugins' });

    await expect(
      fetchRemoteScorecardAndPlugins({
        projectUrl: validProjectUrl,
        auth: testToken,
        fetch: callerFetch,
      })
    ).resolves.toMatchObject({ plugins: 'plugins' });
    expect(callerFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
