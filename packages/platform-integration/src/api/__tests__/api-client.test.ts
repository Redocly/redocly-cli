import { Agent, FormData, Response, fetch } from 'undici';
import type * as undici from 'undici';

import packageJson from '../../../package.json' with { type: 'json' };
import { PlatformApi, type PushPayload, PlatformApiError } from '../api-client.js';

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

function mockFetchResponse(response: any) {
  vi.mocked(fetch).mockResolvedValue(response);
}

describe('ApiClient', () => {
  const testToken = 'test-token';
  const testDomain = 'test-domain.com';
  const testOrg = 'test-org';
  const testProject = 'test-project';
  const command = 'push';
  const version = '1.2.3';
  const expectedUserAgent = `redocly-cli/${version} ${command}`;

  it('should send the current CLI major version when the caller passes none', async () => {
    const [cliMajor] = packageJson.version.split('.');
    mockFetchResponse({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: [{ branchName: 'main' }] }),
    });
    const apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command });

    await apiClient.remotes.getDefaultBranch(testOrg, testProject);

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          'user-agent': `redocly-cli/${cliMajor}.0 ${command}`,
        }),
      })
    );
  });

  it('should append REDOCLY_ENVIRONMENT to the user agent', async () => {
    vi.stubEnv('REDOCLY_ENVIRONMENT', 'redocly-reunite-push-action/v1.4.0');
    mockFetchResponse({
      ok: true,
      json: vi.fn().mockResolvedValue({ data: [{ branchName: 'main' }] }),
    });
    const apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command, version });

    try {
      await apiClient.remotes.getDefaultBranch(testOrg, testProject);
    } finally {
      vi.unstubAllEnvs();
    }

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          'user-agent': `${expectedUserAgent} redocly-reunite-push-action/v1.4.0`,
        }),
      })
    );
  });

  describe('getDefaultBranch()', () => {
    let apiClient: PlatformApi;

    beforeEach(() => {
      apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command, version });
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('should get default project branch', async () => {
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue({
          object: 'list',
          page: { nextPage: null, previousPage: null, limit: 10 },
          data: [{ id: 'rem_1', branchName: 'test-branch' }],
        }),
      });

      const result = await apiClient.remotes.getDefaultBranch(testOrg, testProject);

      expect(fetch).toHaveBeenCalledWith(
        `${testDomain}/api/orgs/${testOrg}/projects/${testProject}/sources`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${testToken}`,
            'user-agent': expectedUserAgent,
          },
          signal: expect.any(AbortSignal),
          dispatcher: expect.any(Object),
        }
      );

      expect(result).toEqual('test-branch');
    });

    it('should throw an error if the project has no source', async () => {
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue({
          object: 'list',
          page: { nextPage: null, previousPage: null, limit: 10 },
          data: [],
        }),
      });

      await expect(apiClient.remotes.getDefaultBranch(testOrg, testProject)).rejects.toThrow(
        new Error('Failed to fetch default branch. Project source not found.')
      );
    });

    it('should throw parsed error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 404,
        json: vi.fn().mockResolvedValue({
          type: 'about:blank',
          title: 'Project source not found',
          detail: 'Not Found',
          object: 'problem',
        }),
      });

      await expect(apiClient.remotes.getDefaultBranch(testOrg, testProject)).rejects.toThrow(
        new PlatformApiError('Failed to fetch default branch. Project source not found.', 404)
      );
    });

    it('should throw statusText error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 404,
        statusText: 'Not found',
        json: vi.fn().mockResolvedValue({
          unknownField: 'unknown-error',
        }),
      });

      await expect(apiClient.remotes.getDefaultBranch(testOrg, testProject)).rejects.toThrow(
        new PlatformApiError('Failed to fetch default branch. Not found.', 404)
      );
    });

    it('should send the request again after a network error', async () => {
      vi.mocked(fetch)
        .mockRejectedValueOnce(
          new TypeError('fetch failed', {
            cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
          })
        )
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ data: [{ branchName: 'test-branch' }] }),
        } as unknown as Response);

      const result = await apiClient.remotes.getDefaultBranch(testOrg, testProject);

      expect(result).toEqual('test-branch');
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('should send all requests through one connection pool', async () => {
      for (const name of ['HTTPS_PROXY', 'HTTP_PROXY', 'http_proxy', 'https_proxy']) {
        vi.stubEnv(name, '');
      }
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [{ branchName: 'test-branch' }] }),
      });
      const otherApiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command });

      await apiClient.remotes.getDefaultBranch(testOrg, testProject);
      await otherApiClient.remotes.getDefaultBranch(testOrg, testProject);

      const [first, second] = vi.mocked(fetch).mock.calls;
      expect(first[1]?.dispatcher).toBeInstanceOf(Agent);
      expect(second[1]?.dispatcher).toBe(first[1]?.dispatcher);
    });

    it('should stop after three network errors', async () => {
      vi.mocked(fetch).mockRejectedValue(
        new TypeError('fetch failed', {
          cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
        })
      );

      await expect(apiClient.remotes.getDefaultBranch(testOrg, testProject)).rejects.toThrow(
        'Failed to fetch default branch. Failed to fetch. Caused by other side closed. Code: UND_ERR_SOCKET'
      );
      expect(fetch).toHaveBeenCalledTimes(3);
    });
  });

  describe('upsert()', () => {
    const remotePayload = {
      mountBranchName: 'remote-mount-branch-name',
      mountPath: 'remote-mount-path',
    };

    const responseMock = {
      id: 'remote-id',
      type: 'CICD',
      mountPath: 'remote-mount-path',
      mountBranchName: 'remote-mount-branch-name',
      organizationId: testOrg,
      projectId: testProject,
    };

    let apiClient: PlatformApi;

    beforeEach(() => {
      apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command, version });
    });

    it('should upsert remote', async () => {
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue(responseMock),
      });

      const result = await apiClient.remotes.upsert(testOrg, testProject, remotePayload);

      expect(fetch).toHaveBeenCalledWith(
        `${testDomain}/api/orgs/${testOrg}/projects/${testProject}/remotes`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${testToken}`,
            'user-agent': expectedUserAgent,
          },
          body: JSON.stringify({
            mountPath: remotePayload.mountPath,
            mountBranchName: remotePayload.mountBranchName,
            type: 'CICD',
            autoMerge: true,
          }),
          signal: expect.any(Object),
          dispatcher: expect.any(Object),
        }
      );

      expect(result).toEqual(responseMock);
    });

    it('should throw parsed error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 403,
        json: vi.fn().mockResolvedValue({
          type: 'about:blank',
          title: 'Not allowed to mount remote outside of project content path: /docs',
          detail: 'Forbidden',
          object: 'problem',
        }),
      });

      await expect(apiClient.remotes.upsert(testOrg, testProject, remotePayload)).rejects.toThrow(
        new PlatformApiError(
          'Failed to upsert remote. Not allowed to mount remote outside of project content path: /docs.',
          403
        )
      );
    });

    it('should throw statusText error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 404,
        statusText: 'Not found',
        json: vi.fn().mockResolvedValue({
          unknownField: 'unknown-error',
        }),
      });

      await expect(apiClient.remotes.upsert(testOrg, testProject, remotePayload)).rejects.toThrow(
        new PlatformApiError('Failed to upsert remote. Not found.', 404)
      );
    });
  });

  describe('push()', () => {
    const testRemoteId = 'test-remote-id';
    const pushPayload = {
      remoteId: testRemoteId,
      commit: {
        message: 'test-message',
        author: {
          name: 'test-name',
          email: 'test-email',
        },
        branchName: 'test-branch-name',
      },
    } as unknown as PushPayload;

    const filesMock = [{ path: 'some-file.yaml', stream: Buffer.from('fefef') }];

    const responseMock = {
      branchName: 'rem/cicd/rem_01he7sr6ys2agb7w0g9t7978fn-main',
      hasChanges: true,
      files: [
        {
          type: 'file',
          name: 'some-file.yaml',
          path: 'docs/remotes/some-file.yaml',
          lastModified: 1698925132394.2993,
          mimeType: 'text/yaml',
        },
      ],
      commitSha: 'bb23a2f8e012ac0b7b9961b57fb40d8686b21b43',
      outdated: false,
    };

    let apiClient: PlatformApi;

    beforeEach(() => {
      apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command, version });
    });

    it('should not send the push again after a network error', async () => {
      vi.mocked(fetch).mockRejectedValue(
        new TypeError('fetch failed', {
          cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
        })
      );

      await expect(
        apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock)
      ).rejects.toThrow('Failed to push. Failed to fetch.');
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('should push to remote', async () => {
      let passedFormData: FormData = new FormData();

      vi.mocked(fetch).mockImplementationOnce(async (_: any, options: any): Promise<Response> => {
        passedFormData = options.body;
        return {
          ok: true,
          json: vi.fn().mockResolvedValue(responseMock),
        } as unknown as Response;
      });

      const formData = new globalThis.FormData();

      formData.append('remoteId', testRemoteId);
      formData.append('commit[message]', pushPayload.commit.message);
      formData.append('commit[author][name]', pushPayload.commit.author.name);
      formData.append('commit[author][email]', pushPayload.commit.author.email);
      formData.append('commit[branchName]', pushPayload.commit.branchName);
      formData.append('files[some-file.yaml]', new Blob([filesMock[0].stream]));

      const result = await apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock);

      expect(fetch).toHaveBeenCalledWith(
        `${testDomain}/api/orgs/${testOrg}/projects/${testProject}/pushes`,
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: `Bearer ${testToken}`,
            'user-agent': expectedUserAgent,
          },
        })
      );

      // Compare FormData property-by-property for Node.js v24 compatibility
      expect(passedFormData).toBeInstanceOf(FormData);
      expect(passedFormData.get('remoteId')).toBe(testRemoteId);
      expect(passedFormData.get('commit[message]')).toBe(pushPayload.commit.message);
      expect(passedFormData.get('commit[author][name]')).toBe(pushPayload.commit.author.name);
      expect(passedFormData.get('commit[author][email]')).toBe(pushPayload.commit.author.email);
      expect(passedFormData.get('commit[branchName]')).toBe(pushPayload.commit.branchName);
      expect(passedFormData.get('files[some-file.yaml]')).toBeInstanceOf(Blob);
      expect(passedFormData.has('replace')).toBe(false);

      expect(result).toEqual(responseMock);
    });

    it('should ask the API to replace the remote files when replace is set', async () => {
      let passedFormData: FormData = new FormData();

      vi.mocked(fetch).mockImplementationOnce(async (_: any, options: any): Promise<Response> => {
        passedFormData = options.body;
        return {
          ok: true,
          json: vi.fn().mockResolvedValue(responseMock),
        } as unknown as Response;
      });

      await apiClient.remotes.push(
        testOrg,
        testProject,
        { ...pushPayload, replace: true },
        filesMock
      );

      expect(passedFormData.get('replace')).toBe('true');
    });

    it('should throw parsed error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 403,
        json: vi.fn().mockResolvedValue({
          type: 'about:blank',
          title: 'Cannot push to remote',
          detail: 'Forbidden',
          object: 'problem',
        }),
      });

      await expect(
        apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock)
      ).rejects.toThrow(new PlatformApiError('Failed to push. Cannot push to remote.', 403));
    });

    it('adds the detail of the error when it says more than the status', async () => {
      mockFetchResponse({
        ok: false,
        status: 403,
        json: vi.fn().mockResolvedValue({
          type: 'about:blank',
          title: 'Cannot push to remote',
          detail: 'The branch main is protected.',
          object: 'problem',
        }),
      });

      await expect(
        apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock)
      ).rejects.toThrow(
        new PlatformApiError(
          'Failed to push. Cannot push to remote. The branch main is protected.',
          403
        )
      );
    });

    it('should throw statusText error if response is not ok', async () => {
      mockFetchResponse({
        ok: false,
        status: 404,
        statusText: 'Not found',
        json: vi.fn().mockResolvedValue({
          unknownField: 'unknown-error',
        }),
      });

      await expect(
        apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock)
      ).rejects.toThrow(new PlatformApiError('Failed to push. Not found.', 404));
    });

    it('gives the status text of an error response with an HTML body', async () => {
      mockFetchResponse(
        new Response('<html><body><h1>502 Bad Gateway</h1></body></html>', {
          status: 502,
          statusText: 'Bad Gateway',
          headers: { 'content-type': 'text/html' },
        })
      );

      await expect(
        apiClient.remotes.push(testOrg, testProject, pushPayload, filesMock)
      ).rejects.toThrow(new PlatformApiError('Failed to push. Bad Gateway.', 502));
    });
  });

  describe('Sunset header', () => {
    const upsertRemoteMock = {
      requestFn: () =>
        apiClient.remotes.upsert(testOrg, testProject, {
          mountBranchName: 'remote-mount-branch-name',
          mountPath: 'remote-mount-path',
        }),
      responseBody: {
        id: 'remote-id',
        type: 'CICD',
        mountPath: 'remote-mount-path',
        mountBranchName: 'remote-mount-branch-name',
        organizationId: testOrg,
        projectId: testProject,
      },
    };

    const getDefaultBranchMock = {
      requestFn: () => apiClient.remotes.getDefaultBranch(testOrg, testProject),
      responseBody: {
        data: [{ branchName: 'test-branch' }],
      },
    };

    const pushMock = {
      requestFn: () =>
        apiClient.remotes.push(
          testOrg,
          testProject,
          {
            remoteId: 'test-remote-id',
            commit: {
              message: 'test-message',
              author: {
                name: 'test-name',
                email: 'test-email',
              },
              branchName: 'test-branch-name',
            },
          },
          [{ path: 'some-file.yaml', stream: Buffer.from('text content') }]
        ),
      responseBody: {
        branchName: 'rem/cicd/rem_01he7sr6ys2agb7w0g9t7978fn-main',
        hasChanges: true,
        files: [
          {
            type: 'file',
            name: 'some-file.yaml',
            path: 'docs/remotes/some-file.yaml',
            lastModified: 1698925132394.2993,
            mimeType: 'text/yaml',
          },
        ],
        commitSha: 'bb23a2f8e012ac0b7b9961b57fb40d8686b21b43',
        outdated: false,
      },
    };

    const endpointMocks = [upsertRemoteMock, getDefaultBranchMock, pushMock];

    let apiClient: PlatformApi;

    beforeEach(() => {
      apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command, version });
    });

    it.each(endpointMocks)(
      'should return an expired sunset warning',
      async ({ responseBody, requestFn }) => {
        const sunsetDate = new Date('2024-09-06T12:30:32.456Z');

        mockFetchResponse({
          ok: true,
          json: vi.fn().mockResolvedValue(responseBody),
          headers: new Headers({
            Sunset: sunsetDate.toISOString(),
          }),
        });

        await requestFn();

        expect(apiClient.getSunsetWarning()).toEqual({ sunsetDate, isSunsetExpired: true });
      }
    );

    it.each(endpointMocks)(
      'should return an upcoming sunset warning',
      async ({ responseBody, requestFn }) => {
        const sunsetDate = new Date(Date.now() + 1000 * 60 * 60 * 24);

        mockFetchResponse({
          ok: true,
          json: vi.fn().mockResolvedValue(responseBody),
          headers: new Headers({
            Sunset: sunsetDate.toISOString(),
          }),
        });

        await requestFn();

        expect(apiClient.getSunsetWarning()).toEqual({ sunsetDate, isSunsetExpired: false });
      }
    );

    it('should return no warning when no response had a sunset header', async () => {
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue(upsertRemoteMock.responseBody),
        headers: new Headers(),
      });

      await upsertRemoteMock.requestFn();

      expect(apiClient.getSunsetWarning()).toBeUndefined();
    });

    it('should prefer the expired warning over an upcoming one', async () => {
      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue(upsertRemoteMock.responseBody),
        headers: new Headers({
          Sunset: new Date('2024-08-06T12:30:32.456Z').toISOString(),
        }),
      });

      await upsertRemoteMock.requestFn();

      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue(getDefaultBranchMock.responseBody),
        headers: new Headers({
          Sunset: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString(),
        }),
      });

      await getDefaultBranchMock.requestFn();

      mockFetchResponse({
        ok: true,
        json: vi.fn().mockResolvedValue(pushMock.responseBody),
        headers: new Headers({
          Sunset: new Date('2024-08-06T12:30:32.456Z').toISOString(),
        }),
      });

      await pushMock.requestFn();

      expect(apiClient.getSunsetWarning()).toEqual({
        sunsetDate: new Date('2024-08-06T12:30:32.456Z'),
        isSunsetExpired: true,
      });
    });
  });
});

describe('ProjectsApi', () => {
  const testToken = 'test-token';
  const testDomain = 'test-domain.com';
  const apiClient = new PlatformApi({ domain: testDomain, apiKey: testToken, command: 'push' });
  const project = {
    id: 'prj_01hksn7dhbmf3nby0aeax6bkvf',
    slug: 'docs',
    name: 'Docs',
    uri: 'https://test-domain.com/api/orgs/org_01hksn7dgmb6jpak0tzzepreq1/projects/prj_01hksn7dhbmf3nby0aeax6bkvf',
  };

  it('finds a project by the organization and project slugs in the path', async () => {
    mockFetchResponse({ ok: true, status: 200, json: vi.fn().mockResolvedValue(project) });

    const result = await apiClient.projects.find('acme', 'docs');

    expect(fetch).toHaveBeenCalledWith(
      `${testDomain}/api/orgs/acme/projects/docs`,
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: `Bearer ${testToken}` }),
      })
    );
    expect(result).toEqual(project);
  });

  it('returns nothing when no project matches', async () => {
    mockFetchResponse({
      ok: false,
      status: 404,
      json: vi.fn().mockResolvedValue({ title: 'Project not found' }),
    });

    await expect(apiClient.projects.find('acme', 'nope')).resolves.toBeUndefined();
  });

  it('wraps API errors of the lookup', async () => {
    mockFetchResponse({
      ok: false,
      status: 403,
      json: vi.fn().mockResolvedValue({ title: 'Forbidden' }),
    });

    await expect(apiClient.projects.find('acme', 'docs')).rejects.toThrow(
      new PlatformApiError('Failed to fetch project. Forbidden.', 403)
    );
  });
});
