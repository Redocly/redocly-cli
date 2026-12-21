import { isAbsoluteUrl, isPlainObject, logger, type Config } from '@redocly/openapi-core';
import { isValidPlatformUrl, type ProjectStatusResponse } from '@redocly/platform-integration';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

import { formatPath } from '../../utils/miscellaneous.js';
import { failure, type Failure, type PublishInput } from './publish-common.js';
import { invalidProjectMessage, parseProject } from './utils.js';

export type LinkedBy = 'flag' | 'project.json' | 'redocly.yaml';

// `organization` and `project` are the slugs or IDs of `--project`, or the IDs of a link.
type ProjectSource = { organization: string; project: string; linkedBy: LinkedBy };

type Link = { residency: string; organizationId: string; projectId: string; input?: string };

const ORGANIZATION_ID = /^org_[0-9abcdefghjkmnpqrstvwxyz]{26}$/;
const PROJECT_ID = /^prj_[0-9abcdefghjkmnpqrstvwxyz]{26}$/;
const LINK_INPUT = /^(?!\/)(?!.*(^|\/)\.\.(\/|$)).+$/;

// `--project`, else `.redocly/project.json` of the input, else `platform.organizationId` and
// `platform.projectId` of the redocly.yaml in the folder that is the input. Undefined when none of
// them names a project. `INVALID_LINK` and `WRONG_ORGANIZATION` come before any request.
export function resolveProject(
  projectFlag: string | undefined,
  input: PublishInput,
  config: Config,
  platformUrl: string
): ProjectSource | Failure | undefined {
  if (projectFlag !== undefined) {
    const projectRef = parseProject(projectFlag);
    return projectRef
      ? { ...projectRef, linkedBy: 'flag' }
      : failure('INVALID_ARGUMENTS', invalidProjectMessage(projectFlag));
  }

  const file = linkFileOf(input);
  if (file && existsSync(file)) {
    const link = readLinkFile(file);
    if (!link) {
      return failure(
        'INVALID_LINK',
        `${formatPath(file)} is not a valid project link. It needs \`residency\`, \`organizationId\` (\`org_\` and 26 characters) and \`projectId\` (\`prj_\` and 26 characters). Fix or delete the file.`
      );
    }
    if (isLinkOf(link, input)) {
      if (link.residency !== platformUrl) {
        return failure(
          'WRONG_ORGANIZATION',
          `${formatPath(file)} links to a project in ${link.residency}, but this command uses ${platformUrl}. Set \`residency: ${link.residency}\` in redocly.yaml, or run again with \`--project <organization>/<project>\`.`,
          {
            type: 'confirm',
            message: `Ask the person to set \`residency: ${link.residency}\` in redocly.yaml and run \`redocly login --residency ${link.residency}\`, then run this command again.`,
          }
        );
      }
      return {
        organization: link.organizationId,
        project: link.projectId,
        linkedBy: 'project.json',
      };
    }
  }

  if (!isConfigFolder(input, config)) {
    return undefined;
  }
  const { organizationId, projectId } = readConfigLink(config);
  if (organizationId === undefined && projectId === undefined) {
    return undefined;
  }
  if (!matches(organizationId, ORGANIZATION_ID) || !matches(projectId, PROJECT_ID)) {
    return failure(
      'INVALID_LINK',
      'redocly.yaml needs both `platform.organizationId` (`org_` and 26 characters) and `platform.projectId` (`prj_` and 26 characters) to link the folder to a project.'
    );
  }
  return { organization: organizationId, project: projectId, linkedBy: 'redocly.yaml' };
}

// Writes `.redocly/project.json` after a publish with `--project`, only when the input has no link.
// Never replaces a file. Returns whether it wrote the link.
export function saveLink(
  input: PublishInput,
  config: Config,
  status: ProjectStatusResponse,
  platformUrl: string
): boolean {
  const projectRef = `${status.organizationSlug}/${status.projectSlug}`;
  const file = linkFileOf(input);
  if (!file) {
    logger.warn(
      `An API alias with a URL root has no folder for the link to ${projectRef}. The next run needs \`--project\`.\n`
    );
    return false;
  }
  if (existsSync(file)) {
    const link = readLinkFile(file);
    if (!link || !isLinkOf(link, input)) {
      logger.warn(
        `${formatPath(file)} does not link this input, so the link to ${projectRef} was not saved. The next run needs \`--project\`.\n`
      );
    }
    return false;
  }
  const configLink = readConfigLink(config);
  const isConfigLinked =
    configLink.organizationId !== undefined || configLink.projectId !== undefined;
  if (isConfigFolder(input, config) && isConfigLinked) {
    return false;
  }

  const link: Link = {
    residency: platformUrl,
    organizationId: status.organizationId,
    projectId: status.projectId,
    input: input.api && path.basename(input.api.path),
  };
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(link, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    logger.warn(
      `The link to ${projectRef} was not saved in ${formatPath(file)}: ${error.message}. The next run needs \`--project\`.\n`
    );
    return false;
  }

  logger.info(`Linked to ${projectRef} in ${formatPath(file)}.\n`);
  if (isConfigFolder(input, config)) {
    logger.info(
      'To keep the link in redocly.yaml, add:\n' +
        'platform:\n' +
        `  organizationId: ${status.organizationId} # ${status.organizationSlug}\n` +
        `  projectId: ${status.projectId} # ${status.projectSlug}\n`
    );
  }
  return true;
}

// Says how to publish to another project after a `NOT_ALLOWED` or `PROJECT_NOT_FOUND` of a linked project.
export function withLinkHint(output: Failure, linkedBy: LinkedBy): Failure {
  if (linkedBy === 'flag' || !['NOT_ALLOWED', 'PROJECT_NOT_FOUND'].includes(output.error.code)) {
    return output;
  }
  const file = linkedBy === 'project.json' ? '.redocly/project.json' : 'redocly.yaml';
  return {
    ...output,
    error: {
      ...output.error,
      message: `${output.error.message} The project comes from the link in ${file}. To publish to another project, remove the link or run again with \`--project <organization>/<project>\`.`,
    },
  };
}

function linkFileOf(input: PublishInput): string | undefined {
  return input.folder && path.join(input.folder, '.redocly', 'project.json');
}

function readLinkFile(file: string): Link | undefined {
  let link: unknown;
  try {
    link = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
  if (
    !isPlainObject(link) ||
    !isResidency(link.residency) ||
    !matches(link.organizationId, ORGANIZATION_ID) ||
    !matches(link.projectId, PROJECT_ID) ||
    !(link.input === undefined || matches(link.input, LINK_INPUT))
  ) {
    return undefined;
  }
  return link as Link;
}

// A link without `input`, or with `.`, is the link of the folder.
function isLinkOf(link: Link, input: PublishInput): boolean {
  const linkInput = path.posix.normalize(link.input ?? '.');
  return linkInput === (input.api ? path.basename(input.api.path) : '.');
}

function isConfigFolder(input: PublishInput, config: Config): boolean {
  return (
    input.kind === 'folder' &&
    !!config.configPath &&
    !isAbsoluteUrl(config.configPath) &&
    realpathSync(path.dirname(path.resolve(config.configPath))) === input.folder
  );
}

function readConfigLink(config: Config) {
  return (config.resolvedConfig.platform ?? {}) as {
    organizationId?: unknown;
    projectId?: unknown;
  };
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

// The origin of a platform URL, as `getPlatformUrl` returns it.
function isResidency(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    URL.canParse(value) &&
    new URL(value).origin === value &&
    isValidPlatformUrl(value)
  );
}
