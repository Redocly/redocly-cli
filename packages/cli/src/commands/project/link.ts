import { isPlainObject, loadConfig, logger, type Config } from '@redocly/openapi-core';
import {
  getPlatformUrl,
  isValidPlatformUrl,
  type ProjectStatusResponse,
} from '@redocly/platform-integration';
import { existsSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

import { formatPath } from '../../utils/miscellaneous.js';
import { failure, type Failure, type ProjectLink, type PublishInput } from './publish-common.js';
import { invalidProjectMessage, parseProject } from './utils.js';

type ProjectRef = { organization: string; project: string };

// The project link of the input. `path` is relative to the current folder.
type InputLink = {
  kind: 'project.json' | 'redocly.yaml';
  path: string;
  organizationId: string;
  projectId: string;
};

// A link of the input that stops every run without `--project` with `failure`.
type BrokenLink = {
  kind: 'broken';
  reason: 'invalid-link' | 'wrong-organization';
  path: string;
  failure: Failure;
};

// The run target: the IDs of the link, or the slugs or IDs of a project that `--project` names or the
// person picks. For a named or picked project, `link` is the link of the input, also a broken one, or
// undefined when it has none.
export type ProjectSource =
  | (ProjectRef & { fromLink: true; link: InputLink })
  | (ProjectRef & { fromLink: false; link: InputLink | BrokenLink | undefined });

type LinkedProject = Pick<
  ProjectStatusResponse,
  'organizationId' | 'organizationSlug' | 'projectId' | 'projectSlug'
>;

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
  const link = await findLink(input, platformUrl);
  if (projectFlag === undefined) {
    if (link?.kind === 'broken') {
      return link.failure;
    }
    return (
      link && { organization: link.organizationId, project: link.projectId, fromLink: true, link }
    );
  }
  const projectRef = parseProject(projectFlag);
  return projectRef
    ? { ...projectRef, fromLink: false, link }
    : failure('INVALID_ARGUMENTS', invalidProjectMessage(projectFlag));
}

// The link of a result whose run target is `project`, for a run that writes no link.
export function linkOf(
  source: ProjectSource,
  project: LinkedProject,
  input: PublishInput
): ProjectLink {
  const { link } = source;
  if (!link) {
    const file = linkFileOf(input);
    return file && linksAnotherInput(file, input)
      ? { kind: 'none', reason: 'file-links-another-input', path: formatPath(file) }
      : { kind: 'none', reason: 'not-linked' };
  }
  if (link.kind === 'broken') {
    return { kind: 'none', reason: link.reason, path: link.path };
  }
  if (link.organizationId !== project.organizationId || link.projectId !== project.projectId) {
    return {
      kind: 'none',
      reason: 'linked-to-another-project',
      path: link.path,
      linkedProject: `${link.organizationId}/${link.projectId}`,
    };
  }
  return link.kind === 'project.json'
    ? { kind: 'project.json', path: link.path, written: false }
    : { kind: 'redocly.yaml', path: link.path };
}

// Writes `.redocly/project.json` of the input. Replaces the file unless it is a valid link of another
// input. Returns the link of the result.
export function saveLink(
  input: PublishInput,
  project: LinkedProject,
  platformUrl: string
): ProjectLink {
  const projectRef = `${project.organizationSlug}/${project.projectSlug}`;
  const file = linkFileOf(input);
  if (!file) {
    logger.warn(
      `An API alias with a URL root has no folder for the link to ${projectRef}. The next run needs \`--project\`.\n`
    );
    return { kind: 'none', reason: 'not-linked' };
  }
  if (linksAnotherInput(file, input)) {
    logger.warn(
      `${formatPath(file)} links another input, so the link to ${projectRef} was not saved. The next run needs \`--project\`.\n`
    );
    return { kind: 'none', reason: 'file-links-another-input', path: formatPath(file) };
  }

  const link: Link = {
    residency: platformUrl,
    organizationId: project.organizationId,
    projectId: project.projectId,
    input: input.api && path.basename(input.api.path),
  };
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    // Removed first, so that a symlink in its place is replaced and not its target.
    if (lstatSync(file, { throwIfNoEntry: false })) {
      unlinkSync(file);
    }
    writeFileSync(file, `${JSON.stringify(link, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    logger.warn(
      `The link to ${projectRef} was not saved in ${formatPath(file)}: ${error instanceof Error ? error.message : String(error)}. The next run needs \`--project\`.\n`
    );
    return { kind: 'none', reason: 'not-linked' };
  }

  logger.info(`Linked to ${projectRef} in ${formatPath(file)}.\n`);
  const configFile = configFileOf(input);
  if (configFile) {
    logger.info(
      `To keep the link in ${formatPath(configFile)}, set these keys under \`platform\`:\n` +
        `  organizationId: ${project.organizationId} # ${project.organizationSlug}\n` +
        `  projectId: ${project.projectId} # ${project.projectSlug}\n`
    );
  }
  return { kind: 'project.json', path: formatPath(file), written: true };
}

// Says how to publish to another project after a `NOT_ALLOWED` or `PROJECT_NOT_FOUND` of a linked project.
export function withLinkHint(output: Failure, source: ProjectSource | undefined): Failure {
  if (
    !source ||
    !source.fromLink ||
    !['NOT_ALLOWED', 'PROJECT_NOT_FOUND'].includes(output.error.code)
  ) {
    return output;
  }
  return {
    ...output,
    error: {
      ...output.error,
      message: `${output.error.message} The project comes from the link in ${source.link.path}. To publish to another project, remove the link, publish with \`--new\` to create a project, or run again with \`--project <organization>/<project>\`.`,
    },
  };
}

async function findLink(
  input: PublishInput,
  platformUrl: string
): Promise<InputLink | BrokenLink | undefined> {
  const file = linkFileOf(input);
  if (file && existsSync(file)) {
    const link = readLinkFile(file);
    if (!link) {
      return invalidLink(
        file,
        `${formatPath(file)} is not a valid project link. It needs \`residency\`, \`organizationId\` (\`org_\` and 26 characters) and \`projectId\` (\`prj_\` and 26 characters). Fix or delete the file.`
      );
    }
    if (isLinkOf(link, input)) {
      if (link.residency !== platformUrl) {
        return wrongOrganization(file, link.residency, platformUrl);
      }
      return {
        kind: 'project.json',
        path: formatPath(file),
        organizationId: link.organizationId,
        projectId: link.projectId,
      };
    }
  }

  const configFile = configFileOf(input);
  if (!configFile) {
    return undefined;
  }
  let config: Config;
  try {
    config = await loadConfig({ configPath: configFile, skipPluginEval: true });
  } catch (error) {
    return invalidLink(
      configFile,
      `${formatPath(configFile)} cannot be read: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  const { organizationId, projectId } = config.resolvedConfig.platform ?? {};
  if (organizationId === undefined && projectId === undefined) {
    return undefined;
  }
  if (!matches(organizationId, ORGANIZATION_ID) || !matches(projectId, PROJECT_ID)) {
    return invalidLink(
      configFile,
      `${formatPath(configFile)} needs both \`platform.organizationId\` (\`org_\` and 26 characters) and \`platform.projectId\` (\`prj_\` and 26 characters) to link the folder to a project.`
    );
  }
  let residency: string;
  try {
    residency = getPlatformUrl(config);
  } catch {
    return invalidLink(
      configFile,
      `The residency in ${formatPath(configFile)} is not valid. Set it to \`us\`, \`eu\` or the full \`https://\` URL of the platform.`
    );
  }
  if (residency !== platformUrl) {
    return wrongOrganization(configFile, residency, platformUrl);
  }
  return { kind: 'redocly.yaml', path: formatPath(configFile), organizationId, projectId };
}

function invalidLink(file: string, message: string): BrokenLink {
  return {
    kind: 'broken',
    reason: 'invalid-link',
    path: formatPath(file),
    failure: failure('INVALID_LINK', message),
  };
}

function wrongOrganization(file: string, residency: string, platformUrl: string): BrokenLink {
  const wrongOrganizationFailure = failure(
    'WRONG_ORGANIZATION',
    `${formatPath(file)} links to a project in ${residency}, but this command uses ${platformUrl}. Run again with \`--residency ${residency}\`, or set \`residency: ${residency}\` in the configuration file that this command uses. To use another project, run again with \`--project <organization>/<project>\`.`,
    {
      type: 'confirm',
      message: `Ask the person to run \`redocly login --residency ${residency}\` in a terminal, then run this command again with \`--residency ${residency}\`.`,
    }
  );
  return {
    kind: 'broken',
    reason: 'wrong-organization',
    path: formatPath(file),
    failure: wrongOrganizationFailure,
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

function linksAnotherInput(file: string, input: PublishInput): boolean {
  const link = readLinkFile(file);
  return link !== undefined && !isLinkOf(link, input);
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
