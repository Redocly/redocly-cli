import type { ReadStream } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import type { Readable } from 'node:stream';
import { FormData } from 'undici';

import { DEFAULT_CLI_VERSION, DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';
import fetchWithTimeout, { type FetchWithTimeoutOptions } from '../utils/fetch-with-timeout.js';
import { getRedoclyEnvironment } from '../utils/redocly-environment.js';
import { createAuthHeaders, type PlatformCredentials } from './auth-headers.js';
import type {
  CreatePullRequestPayload,
  OidcCredentialResponse,
  OrganizationResponse,
  ProjectBuildResponse,
  ProjectResponse,
  ProjectSourcesListResponse,
  ProjectStatusResponse,
  PullRequestCheck,
  PublishResponse,
  PullRequestResponse,
  PushResponse,
  TemporaryProjectResponse,
  UpsertRemoteResponse,
} from './types.js';

interface BaseApiClient {
  request(url: string, options: FetchWithTimeoutOptions): Promise<Response>;
}
type CommandOption = 'push' | 'push-status' | 'project clone';
export type SunsetWarning = { sunsetDate: Date; isSunsetExpired: boolean };
export type SunsetWarningsBuffer = SunsetWarning[];

const RETRIED_ERROR_CODES = new Set(['UND_ERR_SOCKET', 'ECONNRESET']);

export type PlatformApiErrorDetails = {
  // The `code` of the problem, for the problems a client branches on.
  code?: string;
  // From the `Retry-After` header.
  retryAfterSeconds?: number;
  organizationId?: string;
  organizationSlug?: string;
  projectId?: string;
  projectSlug?: string;
};

export class PlatformApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details: PlatformApiErrorDetails = {}
  ) {
    super(message);
  }
}

// The request got no response: the connection failed or closed.
export class PlatformConnectionError extends Error {}

export class PlatformApiClient implements BaseApiClient {
  public sunsetWarnings: SunsetWarningsBuffer = [];

  constructor(
    protected command: string,
    protected version: string = DEFAULT_CLI_VERSION,
    private readonly fetch?: typeof globalThis.fetch
  ) {}

  public async request(url: string, options: FetchWithTimeoutOptions) {
    const environment = getRedoclyEnvironment();
    const headers = {
      ...options.headers,
      'user-agent': `redocly-cli/${this.version} ${this.command}${environment ? ` ${environment}` : ''}`,
    };

    // A GET request has no side effects. The client sends it again when the connection closes.
    // The client does not retry a timeout. The command must fail within the fetch timeout.
    const attempts = options.method === 'GET' ? 3 : 1;

    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetchWithTimeout(url, {
          ...options,
          headers,
          fetch: this.fetch,
        });

        this.collectSunsetWarning(response);

        return response;
      } catch (err) {
        const reason = err instanceof Error && err.cause instanceof Error ? err.cause : err;
        const code = reason instanceof Error && 'code' in reason ? reason.code : undefined;

        if (attempt < attempts && typeof code === 'string' && RETRIED_ERROR_CODES.has(code)) {
          continue;
        }

        const cause = reason instanceof Error ? reason.message || reason.name : String(reason);
        let errorMessage = `Failed to fetch. Caused by ${cause}.`;

        if (typeof code === 'string') {
          errorMessage += ` Code: ${code}`;
        }

        throw new PlatformConnectionError(errorMessage);
      }
    }
  }

  private collectSunsetWarning(response: Response) {
    const sunsetTime = this.getSunsetDate(response);

    if (!sunsetTime) return;

    const sunsetDate = new Date(sunsetTime);

    if (sunsetTime > Date.now()) {
      this.sunsetWarnings.push({
        sunsetDate,
        isSunsetExpired: false,
      });
    } else {
      this.sunsetWarnings.push({
        sunsetDate,
        isSunsetExpired: true,
      });
    }
  }

  private getSunsetDate(response: Response): number | undefined {
    const { headers } = response;

    if (!headers) {
      return;
    }

    const sunsetDate = headers.get('sunset') || headers.get('Sunset');

    if (!sunsetDate) {
      return;
    }

    return Date.parse(sunsetDate);
  }
}

abstract class ResourceApi {
  constructor(
    protected client: BaseApiClient,
    protected readonly domain: string,
    protected readonly authHeaders: Record<string, string>
  ) {}

  protected projectUrl(organization: string, project: string) {
    return `${this.domain}/api/orgs/${encodeURIComponent(organization)}/projects/${encodeURIComponent(project)}`;
  }

  // Prefixes `failure` to the message of any error.
  protected async fetchJson<T>(
    url: string,
    options: FetchWithTimeoutOptions,
    failure: string
  ): Promise<T> {
    try {
      const response = await this.client.request(url, {
        ...options,
        headers: {
          // undici sets the multipart content type with its boundary.
          ...(!(options.body instanceof FormData) && { 'Content-Type': 'application/json' }),
          ...this.authHeaders,
        },
      });

      return await this.getParsedResponse<T>(response);
    } catch (err) {
      const message = `${failure}. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status, err.details);
      }

      if (err instanceof PlatformConnectionError) {
        throw new PlatformConnectionError(message);
      }

      throw new Error(message);
    }
  }

  protected async getParsedResponse<T>(response: Response): Promise<T> {
    if (response.ok) {
      return (await response.json()) as T;
    }

    // A proxy in front of the platform can answer an error without a JSON body.
    const responseBody = await response.json().catch(() => ({}));
    const message = `${responseBody.title || response.statusText || 'Unknown error'}.`;
    // The platform puts the status text in `detail` when the error has nothing more to say.
    const detail = responseBody.detail !== STATUS_CODES[response.status] && responseBody.detail;
    const retryAfterSeconds = Number(response.headers?.get('retry-after')) || undefined;

    throw new PlatformApiError(detail ? `${message} ${detail}` : message, response.status, {
      code: responseBody.code,
      retryAfterSeconds,
      organizationId: responseBody.organizationId,
      organizationSlug: responseBody.organizationSlug,
      projectId: responseBody.projectId,
      projectSlug: responseBody.projectSlug,
    });
  }
}

export class OidcCredentialsApi extends ResourceApi {
  // Needs no auth headers: the GitHub Actions OIDC token in the body is the credential.
  exchange(
    organization: string,
    project: string,
    idToken: string
  ): Promise<OidcCredentialResponse> {
    return this.fetchJson(
      `${this.projectUrl(organization, project)}/oidc-credentials`,
      {
        method: 'POST',
        body: JSON.stringify({ idToken }),
        timeout: DEFAULT_FETCH_TIMEOUT,
        redirect: 'error',
      },
      'Failed to exchange the GitHub OIDC token for an API key'
    );
  }
}

export class OrganizationsApi extends ResourceApi {
  // `organization` accepts an id or a slug.
  find(organization: string): Promise<OrganizationResponse> {
    return this.fetchJson(
      `${this.domain}/api/orgs/${encodeURIComponent(organization)}`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the organization'
    );
  }

  async list(): Promise<OrganizationResponse[]> {
    const { data } = await this.fetchJson<{ data: OrganizationResponse[] }>(
      `${this.domain}/api/orgs?limit=100`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the organizations'
    );

    return data;
  }
}

export class ProjectsApi extends ResourceApi {
  // Both segments accept an id or a slug; the response carries the ids.
  async find(organization: string, project: string): Promise<ProjectResponse | undefined> {
    try {
      const response = await this.client.request(
        `${this.domain}/api/orgs/${encodeURIComponent(organization)}/projects/${encodeURIComponent(project)}`,
        {
          timeout: DEFAULT_FETCH_TIMEOUT,
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders,
          },
        }
      );

      if (response.status === 404) {
        return undefined;
      }

      return await this.getParsedResponse<ProjectResponse>(response);
    } catch (err) {
      const message = `Failed to fetch project. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status);
      }

      throw new Error(message);
    }
  }

  async list(organization: string, limit: number): Promise<ProjectResponse[]> {
    const { data } = await this.fetchJson<{ data: ProjectResponse[] }>(
      `${this.domain}/api/orgs/${encodeURIComponent(organization)}/projects?limit=${limit}`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the projects'
    );

    return data;
  }

  createEmpty(organization: string, name: string | undefined): Promise<ProjectResponse> {
    return this.fetchJson(
      `${this.domain}/api/orgs/${encodeURIComponent(organization)}/projects`,
      { method: 'POST', body: JSON.stringify({ type: 'EMPTY', name }) },
      'Failed to create the project'
    );
  }
}

export class TemporaryProjectsApi extends ResourceApi {
  // Needs no auth headers. `name` has at most 40 characters.
  create(name: string): Promise<TemporaryProjectResponse> {
    return this.fetchJson(
      `${this.domain}/api/temporary-projects`,
      { method: 'POST', body: JSON.stringify({ name }) },
      'Failed to create a temporary project'
    );
  }
}

export class PublishesApi extends ResourceApi {
  // Replaces the whole tree of the default branch with `files`, whose content is compressed with brotli.
  create(
    organization: string,
    project: string,
    files: { path: string; content: Blob }[]
  ): Promise<PublishResponse> {
    const formData = new FormData();

    formData.append('filesContentEncoding', 'br');
    for (const file of files) {
      formData.append(`files[${file.path}]`, file.content, file.path);
    }

    return this.fetchJson(
      `${this.projectUrl(organization, project)}/publishes?target=production`,
      { method: 'POST', body: formData },
      'Failed to publish'
    );
  }

  get(organization: string, project: string, publishId: string): Promise<PublishResponse> {
    return this.fetchJson(
      `${this.projectUrl(organization, project)}/publishes/${encodeURIComponent(publishId)}`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the publish'
    );
  }

  getProjectStatus(organization: string, project: string): Promise<ProjectStatusResponse> {
    return this.fetchJson(
      `${this.projectUrl(organization, project)}/status`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the project status'
    );
  }
}

class RemotesApi extends ResourceApi {
  async getDefaultBranch(organizationId: string, projectId: string) {
    try {
      const response = await this.client.request(
        `${this.domain}/api/orgs/${organizationId}/projects/${projectId}/sources`,
        {
          timeout: DEFAULT_FETCH_TIMEOUT,
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders,
          },
        }
      );

      const sources = await this.getParsedResponse<ProjectSourcesListResponse>(response);
      const [source] = sources.data;

      if (!source) {
        throw new Error('Project source not found.');
      }

      return source.branchName;
    } catch (err) {
      const message = `Failed to fetch default branch. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status);
      }

      throw new Error(message);
    }
  }

  async upsert(
    organizationId: string,
    projectId: string,
    remote: {
      mountPath: string;
      mountBranchName: string;
    }
  ): Promise<UpsertRemoteResponse> {
    try {
      const response = await this.client.request(
        `${this.domain}/api/orgs/${organizationId}/projects/${projectId}/remotes`,
        {
          timeout: DEFAULT_FETCH_TIMEOUT,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders,
          },
          body: JSON.stringify({
            mountPath: remote.mountPath,
            mountBranchName: remote.mountBranchName,
            type: 'CICD',
            autoMerge: true,
          }),
        }
      );

      return await this.getParsedResponse<UpsertRemoteResponse>(response);
    } catch (err) {
      const message = `Failed to upsert remote. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status);
      }

      throw new Error(message);
    }
  }

  async push(
    organizationId: string,
    projectId: string,
    payload: PushPayload,
    files: { path: string; stream: ReadStream | Buffer }[]
  ): Promise<PushResponse> {
    const formData = new FormData();

    formData.append('remoteId', payload.remoteId);
    formData.append('commit[message]', payload.commit.message);
    formData.append('commit[author][name]', payload.commit.author.name);
    formData.append('commit[author][email]', payload.commit.author.email);
    formData.append('commit[branchName]', payload.commit.branchName);
    if (payload.commit.url) {
      formData.append('commit[url]', payload.commit.url);
    }
    if (payload.commit.namespace) {
      formData.append('commit[namespaceId]', payload.commit.namespace);
    }
    if (payload.commit.sha) {
      formData.append('commit[sha]', payload.commit.sha);
    }
    if (payload.commit.repository) {
      formData.append('commit[repositoryId]', payload.commit.repository);
    }
    if (payload.commit.createdAt) {
      formData.append('commit[createdAt]', payload.commit.createdAt);
    }

    for (const file of files) {
      const blob = Buffer.isBuffer(file.stream)
        ? new Blob([file.stream as BlobPart])
        : new Blob([(await streamToBuffer(file.stream)) as BlobPart]);
      formData.append(`files[${file.path}]`, blob, file.path);
    }

    if (payload.isMainBranch) {
      formData.append('isMainBranch', 'true');
    }
    if (payload.replace) {
      formData.append('replace', 'true');
    }
    try {
      const response = await this.client.request(
        `${this.domain}/api/orgs/${organizationId}/projects/${projectId}/pushes`,
        {
          method: 'POST',
          headers: {
            ...this.authHeaders,
          },
          body: formData,
        }
      );

      return await this.getParsedResponse<PushResponse>(response);
    } catch (err) {
      const message = `Failed to push. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status);
      }

      throw new Error(message);
    }
  }

  async getPush({
    organizationId,
    projectId,
    pushId,
  }: {
    organizationId: string;
    projectId: string;
    pushId: string;
  }) {
    try {
      const response = await this.client.request(
        `${this.domain}/api/orgs/${organizationId}/projects/${projectId}/pushes/${pushId}`,
        {
          timeout: DEFAULT_FETCH_TIMEOUT,
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders,
          },
        }
      );

      return await this.getParsedResponse<PushResponse>(response);
    } catch (err) {
      const message = `Failed to get push status. ${err instanceof Error ? err.message : String(err)}`;

      if (err instanceof PlatformApiError) {
        throw new PlatformApiError(message, err.status);
      }

      throw new Error(message);
    }
  }
}

export class PullRequestsApi extends ResourceApi {
  create(
    organization: string,
    project: string,
    pullRequest: CreatePullRequestPayload
  ): Promise<PullRequestResponse> {
    return this.fetchJson(
      `${this.projectUrl(organization, project)}/pull-requests`,
      { method: 'POST', body: JSON.stringify(pullRequest) },
      'Failed to open a pull request'
    );
  }

  // The most recent pull request of the branch, whatever its status.
  async findLatest(
    organization: string,
    project: string,
    branchName: string
  ): Promise<PullRequestResponse | undefined> {
    const query = new URLSearchParams({ branchName, limit: '1' });
    const { data } = await this.fetchJson<{ data: PullRequestResponse[] }>(
      `${this.projectUrl(organization, project)}/pull-requests?${query}`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the pull request'
    );

    return data[0];
  }

  // The checks of the head commit of the pull request.
  listChecks(
    organization: string,
    project: string,
    pullRequestId: string
  ): Promise<PullRequestCheck[]> {
    return this.fetchJson(
      `${this.projectUrl(organization, project)}/pull-requests/${encodeURIComponent(pullRequestId)}/checks`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the checks'
    );
  }
}

export class BuildsApi extends ResourceApi {
  async findLatestByCommit(
    organization: string,
    project: string,
    commitHash: string
  ): Promise<ProjectBuildResponse | undefined> {
    const query = new URLSearchParams({ limit: '1', filter: `commitHash:${commitHash}` });
    const { data } = await this.fetchJson<{ data: ProjectBuildResponse[] }>(
      `${this.projectUrl(organization, project)}/builds?${query}`,
      { method: 'GET', timeout: DEFAULT_FETCH_TIMEOUT },
      'Failed to get the build'
    );

    return data[0];
  }
}

export class PlatformApi {
  private apiClient: PlatformApiClient;

  public projects: ProjectsApi;
  public remotes: RemotesApi;

  constructor({
    domain,
    command,
    version,
    ...credentials
  }: PlatformCredentials & {
    domain: string;
    command: CommandOption;
    version?: string;
  }) {
    this.apiClient = new PlatformApiClient(command, version);
    const authHeaders = createAuthHeaders(credentials);

    this.projects = new ProjectsApi(this.apiClient, domain, authHeaders);
    this.remotes = new RemotesApi(this.apiClient, domain, authHeaders);
  }

  // The most urgent sunset warning the Redocly platform API sent through this client so far, if any.
  public getSunsetWarning(): SunsetWarning | undefined {
    return getMostUrgentSunsetWarning(this.apiClient.sunsetWarnings);
  }
}

// An expired sunset comes first, then the closest upcoming one.
export function getMostUrgentSunsetWarning(
  sunsetWarnings: SunsetWarning[]
): SunsetWarning | undefined {
  const [mostUrgent] = [...sunsetWarnings].sort((a, b) => {
    if (a.isSunsetExpired !== b.isSunsetExpired) {
      return a.isSunsetExpired ? -1 : 1;
    }

    return a.sunsetDate > b.sunsetDate ? 1 : -1;
  });

  return mostUrgent;
}

export type PushPayload = {
  remoteId: string;
  commit: {
    message: string;
    branchName: string;
    sha?: string;
    url?: string;
    createdAt?: string;
    namespace?: string;
    repository?: string;
    author: {
      name: string;
      email: string;
      image?: string;
    };
  };
  isMainBranch?: boolean;
  replace?: boolean;
};

export async function streamToBuffer(stream: ReadStream | Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
