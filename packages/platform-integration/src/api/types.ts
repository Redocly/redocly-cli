export type OrganizationResponse = {
  id: string;
  slug: string;
  name: string;
};

export type ProjectResponse = {
  id: string;
  slug: string;
  name: string;
  // Canonical self-link: `${domain}/api/orgs/{organizationId}/projects/{id}`.
  uri: string;
};

export type ProjectSourceResponse = {
  branchName: string;
  contentPath: string;
  isInternal: boolean;
};

export type ProjectSourcesListResponse = {
  object: 'list';
  page: { nextPage: string | null; previousPage: string | null; limit: number };
  data: ProjectSourceResponse[];
};

export type UpsertRemoteResponse = {
  id: string;
  type: 'CICD';
  mountPath: string;
  mountBranchName: string;
  organizationId: string;
  projectId: string;
};

export type PushResponse = {
  id: string;
  remoteId: string;
  isMainBranch: boolean;
  isOutdated: boolean;
  hasChanges: boolean;
  replace: boolean;
  scoutJobId: string | null;
  uploadedFiles: Array<{ path: string; mimeType: string }>;
  commit: {
    branchName: string;
    message: string;
    createdAt: string | null;
    namespaceId: string | null;
    repositoryId: string | null;
    url: string | null;
    sha: string | null;
    author: {
      name: string;
      email: string;
      image: string | null;
    };
    statuses: Array<{
      name: string;
      description: string;
      status: 'pending' | 'running' | 'success' | 'failed';
      url: string | null;
    }>;
  };
  remote: {
    commits: {
      sha: string;
      branchName: string;
    }[];
  };
  status: PushStatusResponse;
};

export type DeploymentStatusResponse = {
  deploy: {
    url: string | null;
    status: DeploymentStatus;
  };
  scorecard: ScorecardItem[];
  linkCheck?: ScorecardItem;
};

export type PushStatusResponse = {
  preview: DeploymentStatusResponse;
  production: DeploymentStatusResponse;
};

export type ScorecardItem = {
  name: string;
  status: PushStatusBase;
  description: string;
  url: string;
};

export type PushStatusBase = 'pending' | 'success' | 'running' | 'failed';

export type DeploymentStatus = 'skipped' | PushStatusBase;

export type CreatePullRequestPayload = {
  branchName: string;
  title: string;
  description?: string;
  // Defaults to the default branch of the project.
  targetBranchName?: string;
  isDraft?: boolean;
};

export type PullRequestResponse = {
  id: string;
  number: number;
  title: string;
  status: 'OPEN' | 'CLOSED' | 'MERGED';
  isDraft?: boolean;
  reviewDecision?: 'APPROVED' | 'REQUESTED_CHANGES' | 'REVIEW_REQUIRED';
  headCommitHash?: string;
};

export type PullRequestCheck = {
  context: string;
  state: 'PENDING' | 'IN_PROGRESS' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
  description?: string;
  targetUrl?: string;
};

export type ProjectBuildResponse = {
  url: string;
  deploymentStatus: 'NOT_STARTED' | 'SKIPPED' | 'IN_PROGRESS' | 'SUCCESS' | 'FAILED';
};

export type OidcCredentialResponse = { apiKey: string; expiresAt: string };

export type BuildErrorResponse = {
  // Path in the published folder; null for an error with no file.
  file: string | null;
  line: number | null;
  message: string;
  code: string;
};

export type PublishResponse = {
  id: string;
  target: 'production';
  // `building` is the only state that is not final.
  status: 'building' | 'succeeded' | 'failed' | 'superseded';
  // Present only when `status` is `failed`.
  failure?: { reason: 'build' | 'checks' | 'deployment'; message: string };
  hasChanges: boolean;
  commitSha: string;
  siteUrl: string;
  buildUrl: string | null;
  buildErrors?: BuildErrorResponse[];
  // The number of errors before `buildErrors` was cut to 100.
  buildErrorCount?: number;
};

export type ProjectStatusResponse = {
  projectId: string;
  projectSlug: string;
  organizationId: string;
  organizationSlug: string;
  // The project source is GitHub, GitLab, Bitbucket or Azure DevOps, so a publish is refused.
  gitConnected: boolean;
  // Present when `gitConnected` is `true`.
  repositoryUrl?: string;
  // A production publish from this caller would pass the role and source checks.
  canPublishProd: boolean;
  // `temporary` replaces `published` for an unclaimed temporary project.
  publishState: 'unpublished' | 'building' | 'failed' | 'published' | 'temporary';
  siteUrl: string;
  // Present for an unclaimed temporary project.
  expiresAt?: string;
  // Absent when `publishState` is `unpublished`.
  commitSha?: string;
  buildUrl?: string;
  buildErrors?: BuildErrorResponse[];
  buildErrorCount?: number;
};

export type TemporaryProjectResponse = {
  organizationId: string;
  projectId: string;
  // A secret that only this answer has. Works only for this project, until `expiresAt`.
  apiKey: string;
  siteUrl: string;
  // The page where a person claims the project. Only this answer has it.
  claimUrl: string;
  expiresAt: string;
};
