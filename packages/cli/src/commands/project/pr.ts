import { HandledError, logger } from '@redocly/openapi-core';
import {
  buildProjectGitUrl,
  createPullRequest,
  getPullRequestStatus,
  parseProjectGitUrl,
  RedoclyOAuthClient,
  resolveHostedProject,
  type HostedProject,
  type PullRequestStatus,
  type ResolvedHostedProject,
} from '@redocly/platform-integration';
import { readFile } from 'node:fs/promises';

import type { CommandArgs } from '../../wrapper.js';
import { asHandledError, runGit } from './utils.js';

export type ProjectPrCreateArgv = {
  title?: string;
  body?: string;
  'body-file'?: string;
  base?: string;
  draft?: boolean;
};

const REVIEW_DECISIONS = {
  APPROVED: 'approved',
  REQUESTED_CHANGES: 'changes requested',
  REVIEW_REQUIRED: 'review required',
};

const CHECK_STATES = {
  PENDING: 'pending',
  IN_PROGRESS: 'pending',
  SUCCESS: 'passed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};

// Opens a pull request in the Redocly platform for the current branch of a clone made by `project clone`,
// and prints its URL.
export async function handleProjectPrCreate({ argv, version }: CommandArgs<ProjectPrCreateArgv>) {
  const { project, branch } = await readClone();
  const pushed = await runGit(
    ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`],
    {
      capture: true,
    }
  );
  if (pushed.code !== 0) {
    throw new HandledError(`Push the branch first: \`git push -u origin ${branch}\`.`);
  }

  const accessToken = await readLoginToken(project.platformUrl, version);
  const resolved = await resolveClone(project, accessToken, version, 'project pr create');
  const pullRequest = await createPullRequest({
    ...resolved,
    accessToken,
    version,
    branch,
    title: argv.title ?? (await runGit(['log', '-1', '--format=%s'], { capture: true })).output,
    description: await readBody(argv),
    base: argv.base,
    draft: argv.draft,
  }).catch(asHandledError);

  logger.output(`${pullRequestUrl(resolved, pullRequest.number)}\n`);
}

// Prints the latest pull request of the current branch.
export async function handleProjectPrStatus({ version }: { version: string }) {
  const { project, branch } = await readClone();
  const accessToken = await readLoginToken(project.platformUrl, version);
  const resolved = await resolveClone(project, accessToken, version, 'project pr status');
  const status = await getPullRequestStatus({
    ...resolved,
    accessToken,
    version,
    branch,
  }).catch(asHandledError);
  if (!status) {
    throw new HandledError(
      `No pull request for \`${branch}\`. Open one with \`redocly project pr create\`.`
    );
  }

  logger.output(
    formatPullRequestStatus(status, pullRequestUrl(resolved, status.pullRequest.number))
  );
}

export function formatPullRequestStatus(
  { pullRequest, checks, previewUrl }: PullRequestStatus,
  url: string
): string {
  const state =
    pullRequest.status === 'OPEN' && pullRequest.isDraft
      ? 'draft'
      : pullRequest.status.toLowerCase();
  const review = pullRequest.reviewDecision ? REVIEW_DECISIONS[pullRequest.reviewDecision] : 'none';
  const lines = [
    `#${pullRequest.number} ${pullRequest.title}`,
    url,
    `State: ${state}`,
    `Review: ${review}`,
    checks.length > 0 ? 'Checks:' : 'Checks: none',
    ...checks.map(
      (check) =>
        `  ${CHECK_STATES[check.state].padEnd(9)} ${check.context}` +
        (check.description ? ` - ${check.description}` : '') +
        (check.targetUrl ? ` ${check.targetUrl}` : '')
    ),
    `Preview: ${previewUrl ?? 'not ready'}`,
  ];

  return `${lines.join('\n')}\n`;
}

// `--body-file -` reads the body from standard input.
export async function readBody({ body, 'body-file': bodyFile }: ProjectPrCreateArgv) {
  if (bodyFile === undefined) {
    return body;
  }
  if (bodyFile === '-') {
    let text = '';
    for await (const chunk of process.stdin) {
      text += chunk;
    }
    return text;
  }

  try {
    return await readFile(bodyFile, 'utf8');
  } catch (error) {
    throw new HandledError(
      `Can't read the body file \`${bodyFile}\`: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

// The Redocly-hosted project of the `origin` remote and the checked-out branch.
async function readClone() {
  const remote = await runGit(['remote', 'get-url', 'origin'], { capture: true });
  const project = parseProjectGitUrl(remote.output);
  if (!project) {
    throw new HandledError(
      'Run this command in a clone of a Redocly-hosted project. Clone one with `redocly project clone`.'
    );
  }

  const { output: branch } = await runGit(['branch', '--show-current'], { capture: true });
  if (!branch) {
    throw new HandledError('Check out a branch first.');
  }

  return { project, branch };
}

// Clones made before `project clone` switched to ids have the slugs in the `origin` URL.
async function resolveClone(
  project: HostedProject,
  accessToken: string,
  version: string,
  command: string
): Promise<ResolvedHostedProject> {
  const resolved = await resolveHostedProject({ ...project, accessToken, version, command }).catch(
    asHandledError
  );
  if (resolved.organization !== project.organization || resolved.project !== project.project) {
    const url = buildProjectGitUrl(resolved.platformUrl, resolved.organization, resolved.project);
    logger.warn(
      `Organization and project slugs are deprecated. Use the ids instead: git remote set-url origin ${url}\n`
    );
  }

  return resolved;
}

async function readLoginToken(platformUrl: string, version: string) {
  const accessToken = await new RedoclyOAuthClient(version).getAccessToken(platformUrl);
  if (!accessToken) {
    throw new HandledError(
      `You are not logged in to ${platformUrl}. Run \`redocly login --residency ${platformUrl}\`.`
    );
  }

  return accessToken;
}

function pullRequestUrl(
  { platformUrl, organizationSlug, projectSlug }: ResolvedHostedProject,
  number: number
) {
  return `${platformUrl}/org/${encodeURIComponent(organizationSlug)}/project/${encodeURIComponent(projectSlug)}/pull-requests/${number}`;
}
