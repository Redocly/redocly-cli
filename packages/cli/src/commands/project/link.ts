import { isPlainObject, loadConfig, logger, type Config } from '@redocly/openapi-core';
import {
  getPlatformUrl,
  isValidPlatformUrl,
  type ProjectStatusResponse,
} from '@redocly/platform-integration';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

import { formatPath } from '../../utils/miscellaneous.js';
import { failure, type Failure, type PublishInput } from './publish-common.js';
import { invalidProjectMessage, parseProject } from './utils.js';

type ProjectRef = { organization: string; project: string };

// `organization` and `project` are the slugs or IDs of `--project`, or the IDs of a link. `file` is
// the link file. For `--project`, `isLinked` says whether the input has a link, also an invalid one,
// and `configFile` is the redocly.yaml of the folder that is the input.
type ProjectSource =
  | (ProjectRef & { linkedBy: 'project.json' | 'redocly.yaml'; file: string })
  | (ProjectRef & { linkedBy: 'flag'; isLinked: boolean; configFile?: string });

type Link = { residency: string; organizationId: string; projectId: string; input?: string };

const ORGANIZATION_ID = /^org_[0-9abcdefghjkmnpqrstvwxyz]{26}$/;
const PROJECT_ID = /^prj_[0-9abcdefghjkmnpqrstvwxyz]{26}$/;
const LINK_INPUT = /^(?!\/)(?!.*(^|\/)\.\.(\/|$)).+$/;

// `--project`, else `.redocly/project.json` of the input, else `platform.organizationId` and
// `platform.projectId` of the redocly.yaml in the folder that is the input, whatever the current
// folder and `--config`. Undefined when none of them names a project. `INVALID_LINK` and
// `WRONG_ORGANIZATION` come before any request.
export async function resolveProject(
  projectFlag: string | undefined,
  input: PublishInput,
  platformUrl: string
): Promise<ProjectSource | Failure | undefined> {
  const configFile = configFileOf(input);
  const link = await findLink(input, configFile, platformUrl);
  if (projectFlag === undefined) {
    return link;
  }
  const projectRef = parseProject(projectFlag);
  return projectRef
    ? { ...projectRef, linkedBy: 'flag', isLinked: link !== undefined, configFile }
    : failure('INVALID_ARGUMENTS', invalidProjectMessage(projectFlag));
}

// Writes `.redocly/project.json` after a publish with `--project`, only when the input has no link.
// Never replaces a file. Returns whether it wrote the link.
export function saveLink(
  input: PublishInput,
  source: Extract<ProjectSource, { linkedBy: 'flag' }>,
  status: ProjectStatusResponse,
  platformUrl: string
): boolean {
  if (source.isLinked) {
    return false;
  }
  const projectRef = `${status.organizationSlug}/${status.projectSlug}`;
  const file = linkFileOf(input);
  if (!file) {
    logger.warn(
      `An API alias with a URL root has no folder for the link to ${projectRef}. The next run needs \`--project\`.\n`
    );
    return false;
  }
  if (existsSync(file)) {
    logger.warn(
      `${formatPath(file)} links another input, so the link to ${projectRef} was not saved. The next run needs \`--project\`.\n`
    );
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
      `The link to ${projectRef} was not saved in ${formatPath(file)}: ${error instanceof Error ? error.message : String(error)}. The next run needs \`--project\`.\n`
    );
    return false;
  }

  logger.info(`Linked to ${projectRef} in ${formatPath(file)}.\n`);
  if (source.configFile) {
    logger.info(
      `To keep the link in ${formatPath(source.configFile)}, add:\n` +
        'platform:\n' +
        `  organizationId: ${status.organizationId} # ${status.organizationSlug}\n` +
        `  projectId: ${status.projectId} # ${status.projectSlug}\n`
    );
  }
  return true;
}

// Says how to publish to another project after a `NOT_ALLOWED` or `PROJECT_NOT_FOUND` of a linked project.
export function withLinkHint(output: Failure, source: ProjectSource): Failure {
  if (
    source.linkedBy === 'flag' ||
    !['NOT_ALLOWED', 'PROJECT_NOT_FOUND'].includes(output.error.code)
  ) {
    return output;
  }
  return {
    ...output,
    error: {
      ...output.error,
      message: `${output.error.message} The project comes from the link in ${formatPath(source.file)}. To publish to another project, remove the link or run again with \`--project <organization>/<project>\`.`,
    },
  };
}

async function findLink(
  input: PublishInput,
  configFile: string | undefined,
  platformUrl: string
): Promise<ProjectSource | Failure | undefined> {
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
        return wrongOrganization(file, link.residency, platformUrl);
      }
      return {
        organization: link.organizationId,
        project: link.projectId,
        linkedBy: 'project.json',
        file,
      };
    }
  }

  if (!configFile) {
    return undefined;
  }
  let config: Config;
  try {
    config = await loadConfig({ configPath: configFile, skipPluginEval: true });
  } catch (error) {
    return failure(
      'INVALID_LINK',
      `${formatPath(configFile)} cannot be read: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  // The cast goes away when `@redocly/config` types these keys (Redocly/redocly#38341).
  const { organizationId, projectId } = (config.resolvedConfig.platform ?? {}) as {
    organizationId?: unknown;
    projectId?: unknown;
  };
  if (organizationId === undefined && projectId === undefined) {
    return undefined;
  }
  if (!matches(organizationId, ORGANIZATION_ID) || !matches(projectId, PROJECT_ID)) {
    return failure(
      'INVALID_LINK',
      `${formatPath(configFile)} needs both \`platform.organizationId\` (\`org_\` and 26 characters) and \`platform.projectId\` (\`prj_\` and 26 characters) to link the folder to a project.`
    );
  }
  const residency = getPlatformUrl(config);
  if (residency !== platformUrl) {
    return wrongOrganization(configFile, residency, platformUrl);
  }
  return {
    organization: organizationId,
    project: projectId,
    linkedBy: 'redocly.yaml',
    file: configFile,
  };
}

function wrongOrganization(file: string, residency: string, platformUrl: string): Failure {
  return failure(
    'WRONG_ORGANIZATION',
    `${formatPath(file)} links to a project in ${residency}, but this command uses ${platformUrl}. Set \`residency: ${residency}\` in redocly.yaml, or run again with \`--project <organization>/<project>\`.`,
    {
      type: 'confirm',
      message: `Ask the person to set \`residency: ${residency}\` in redocly.yaml and run \`redocly login --residency ${residency}\`, then run this command again.`,
    }
  );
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

function configFileOf(input: PublishInput): string | undefined {
  const configFile = input.kind === 'folder' && path.join(input.folder, 'redocly.yaml');
  return configFile && existsSync(configFile) ? configFile : undefined;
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
