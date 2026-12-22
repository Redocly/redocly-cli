import { capitalize, HandledError, logger, type OutputFormat } from '@redocly/openapi-core';
import {
  getDomain,
  getMostUrgentSunsetWarning,
  getPlatformCredentials,
  getPushStatus,
  PlatformApiError,
  SessionCheckError,
  waitForDeployment,
  type BuildType,
  type DeploymentStatus,
  type DeploymentStatusResponse,
  type PushResponse,
  type ScorecardItem,
  type SunsetWarning,
  type PlatformCredentials,
  type ProjectRefResolution,
} from '@redocly/platform-integration';
import * as colors from 'colorette';

import { printExecutionTime } from '../utils/miscellaneous.js';
import { Spinner } from '../utils/spinner.js';
import type { CommandArgs } from '../wrapper.js';
import { notLoggedInMessage } from './project/utils.js';

export type PushStatusArgv = {
  organization: string;
  project: string;
  pushId: string;
  domain?: string;
  format?: Extract<OutputFormat, 'stylish'>;
  wait?: boolean;
  'max-execution-time'?: number; // in seconds
  'retry-interval'?: number; // in seconds
  'start-time'?: number; // in milliseconds
  'continue-on-deploy-failures'?: boolean;
};

export interface PushStatusSummary {
  preview: DeploymentStatusResponse;
  production: DeploymentStatusResponse | null;
  commit: PushResponse['commit'];
}

export class DeploymentError extends Error {}

export async function handlePushStatus({
  argv,
  version,
}: CommandArgs<PushStatusArgv>): Promise<PushStatusSummary | void> {
  const startedAt = performance.now();
  const spinner = new Spinner();

  const { organization, project, pushId, wait } = argv;
  const domain = argv.domain || getDomain();
  const continueOnDeployFailures = argv['continue-on-deploy-failures'] || false;
  // Shared by the preview and production waits, so both fit in one max-execution-time window.
  const startTime = argv['start-time'] || Date.now();
  // Both waits may report a sunset warning; it is printed once, even when the deployment failed.
  const sunsetWarnings: SunsetWarning[] = [];
  // The first status call looks slugs up and prints the notice; the production wait reuses its result.
  let projectRef = { organization, project };

  try {
    const credentials = requireCredentials(
      domain,
      await getPlatformCredentials(domain, version, {
        organization,
        project,
        command: 'push-status',
      }).catch(noSessionWhenUnchecked)
    );
    const statusOptions = {
      domain,
      ...credentials,
      ...projectRef,
      pushId,
      version,
      onSunsetWarning: (warning: SunsetWarning) => sunsetWarnings.push(warning),
      onSlugDeprecated: (resolution: ProjectRefResolution) => {
        printSlugDeprecation(resolution);
        projectRef = { organization: resolution.organizationId, project: resolution.projectId };
      },
    };
    const waitOptions = {
      ...statusOptions,
      maxExecutionTime: argv['max-execution-time'],
      retryIntervalMs: argv['retry-interval'] ? argv['retry-interval'] * 1000 : undefined,
      startTime,
    };
    const showProgress = (buildType: BuildType) => (pendingPush: PushResponse) => {
      const { status, url } = pendingPush.status[buildType].deploy;
      spinner.start(getMessage({ status, url, buildType, wait }));
    };

    let push = wait
      ? await waitForDeployment({
          ...waitOptions,
          buildType: 'preview',
          onRetry: showProgress('preview'),
        })
      : await getPushStatus(statusOptions);

    printPushStatus({ buildType: 'preview', spinner, push, continueOnDeployFailures });
    printChecks(push.status.preview);

    if (wait && push.isMainBranch && push.status.preview.deploy.status === 'success') {
      push = await waitForDeployment({
        ...waitOptions,
        ...projectRef,
        buildType: 'production',
        onRetry: showProgress('production'),
      });
    }

    if (push.isMainBranch) {
      printPushStatus({ buildType: 'production', spinner, push, continueOnDeployFailures });
      printChecks(push.status.production);
    }
    printPushStatusInfo({ organization, project, pushId, startedAt });

    return {
      preview: push.status.preview,
      production: push.isMainBranch ? push.status.production : null,
      commit: push.commit,
    };
  } catch (err) {
    spinner.stop(); // Spinner can block process exit, so we need to stop it explicitly.

    handlePlatformError('✗ Failed to get push status.', err);
  } finally {
    spinner.stop(); // Spinner can block process exit, so we need to stop it explicitly.
    printSunsetWarning('push-status', sunsetWarnings);
  }
}

export function requireCredentials(
  domain: string,
  credentials: PlatformCredentials | undefined
): PlatformCredentials {
  if (credentials) {
    return credentials;
  }

  throw new Error(
    `${notLoggedInMessage(domain)} In a GitHub Actions workflow, you can also grant the job \`permissions: id-token: write\` and trust the repository on the CI/CD access tab of Remote content in the project.`
  );
}

// `push` and `push-status` report a session that cannot be checked as no session.
export function noSessionWhenUnchecked(error: unknown): undefined {
  if (error instanceof SessionCheckError) {
    return undefined;
  }
  throw error;
}

export function handlePlatformError(message: string, error: unknown): never {
  if (error instanceof DeploymentError) {
    throw new HandledError(error.message);
  }

  if (error instanceof PlatformApiError) {
    throw new HandledError(`${message} Reason: ${error.message} (status: ${error.status})\n`);
  }

  throw new HandledError(
    `${message} Reason: ${error instanceof Error ? error.message : String(error)}\n`
  );
}

export function printSlugDeprecation({ organizationId, projectId }: ProjectRefResolution): void {
  logger.warn(
    `Organization and project slugs are deprecated. Use the ids instead: --organization ${organizationId} --project ${projectId}\n`
  );
}

// Prints the most urgent of the sunset warnings a command collected, once.
export function printSunsetWarning(
  command: 'push' | 'push-status',
  sunsetWarnings: SunsetWarning[]
): void {
  const sunsetWarning = getMostUrgentSunsetWarning(sunsetWarnings);

  if (!sunsetWarning) {
    return;
  }

  const updateVersionMessage = `Update to the latest version by running "npm install @redocly/cli@latest".`;

  if (sunsetWarning.isSunsetExpired) {
    logger.error(
      `The "${command}" command is not compatible with your version of Redocly CLI. ${updateVersionMessage}\n\n`
    );
  } else {
    logger.warn(
      `The "${command}" command will be incompatible with your version of Redocly CLI after ${sunsetWarning.sunsetDate.toLocaleString()}. ${updateVersionMessage}\n\n`
    );
  }
}

function printPushStatusInfo({
  organization,
  project,
  pushId,
  startedAt,
}: {
  organization: string;
  project: string;
  pushId: string;
  startedAt: number;
}) {
  logger.info(
    `\nProcessed push-status for ${colors.yellow(organization)}, ${colors.yellow(
      project
    )} and pushID ${colors.yellow(pushId)}.\n`
  );
  printExecutionTime('push-status', startedAt, 'Finished');
}

function printPushStatus({
  buildType,
  spinner,
  push,
  continueOnDeployFailures,
}: {
  buildType: BuildType;
  spinner: Spinner;
  push: PushResponse;
  continueOnDeployFailures: boolean;
}) {
  if (push.isOutdated || !push.hasChanges) {
    logger.warn(
      `Files not added to your project. Reason: ${push.isOutdated ? 'outdated' : 'no changes'}.\n`
    );
  } else {
    displayDeploymentAndBuildStatus({
      deploymentStatus: push.status[buildType],
      buildType,
      spinner,
      continueOnDeployFailures,
    });
  }
}

function printChecks({ scorecard, linkCheck }: DeploymentStatusResponse) {
  printCheckSection('Scorecard', scorecard);
  printCheckSection('Link check', linkCheck ? [linkCheck] : []);
}

function printCheckSection(title: string, checks: ScorecardItem[]) {
  if (checks.length === 0) {
    return;
  }
  logger.output(`\n${colors.magenta(title)}:`);
  for (const check of checks) {
    logger.output(`
    ${colors.magenta('Name')}: ${check.name}
    ${colors.magenta('Status')}: ${check.status}
    ${colors.magenta('URL')}: ${colors.cyan(check.url)}
    ${colors.magenta('Description')}: ${check.description}\n`);
  }
  logger.output(`\n`);
}

function getFailedChecksMessage({ scorecard, linkCheck }: DeploymentStatusResponse): string {
  const failedChecks = [...scorecard, ...(linkCheck ? [linkCheck] : [])].filter(
    (check) => check.status === 'failed'
  );

  if (failedChecks.length === 0) {
    return '';
  }

  const lines = failedChecks.map((check) => `  ${check.name}: ${check.description}`);

  return `\n${colors.magenta('Failed checks')}:\n${lines.join('\n')}`;
}

function displayDeploymentAndBuildStatus({
  deploymentStatus,
  spinner,
  buildType,
  continueOnDeployFailures,
}: {
  deploymentStatus: DeploymentStatusResponse;
  spinner: Spinner;
  buildType: BuildType;
  continueOnDeployFailures: boolean;
}) {
  const { status, url } = deploymentStatus.deploy;
  const message = getMessage({ status, url, buildType });

  spinner.stop();

  if (status === 'failed' && !continueOnDeployFailures) {
    throw new DeploymentError(`${message}${getFailedChecksMessage(deploymentStatus)}`);
  }

  logger.output(message);
}

function getMessage({
  status,
  url,
  buildType,
  wait,
}: {
  status: DeploymentStatus;
  url: string | null;
  buildType: BuildType;
  wait?: boolean;
}): string {
  switch (status) {
    case 'skipped':
      return `${colors.yellow(`Skipped ${buildType}`)}\n`;

    case 'pending': {
      const message = `${colors.yellow(`Pending ${buildType}`)}`;
      return wait ? message : `Status: ${message}\n`;
    }
    case 'running': {
      const message = `${colors.yellow(`Running ${buildType}`)}`;
      return wait ? message : `Status: ${message}\n`;
    }
    case 'success':
      return `${colors.green(`🚀 ${capitalize(buildType)} deploy success.`)}\n${colors.magenta(
        `${capitalize(buildType)} URL`
      )}: ${colors.cyan(url || 'No URL yet.')}\n`;

    case 'failed':
      return `${colors.red(`❌ ${capitalize(buildType)} deploy fail.`)}\n${colors.magenta(
        `${capitalize(buildType)} URL`
      )}: ${colors.cyan(url || 'No URL yet.')}`;

    default: {
      const message = `${colors.yellow(`No status yet for ${buildType} deploy`)}`;

      return wait ? message : `Status: ${message}\n`;
    }
  }
}
