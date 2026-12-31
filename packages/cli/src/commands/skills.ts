import { HandledError, logger } from '@redocly/openapi-core';
import { bold, cyan, gray, green, red, yellow } from 'colorette';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, relative, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';
import { bundledSkills, skillFileExtensions } from '../utils/package.js';
import { type CommandArgs } from '../wrapper.js';

export type SkillsArgv = {
  agent?: string[];
  global?: boolean;
  list?: boolean;
  'cli-only'?: boolean;
};

type OwnFolderAgent = {
  name: string;
  projectDir: string;
  homeDir: string;
};

type Skill = {
  name: string;
  description: string;
  // Paths relative to the skill folder, with forward slashes.
  files: Map<string, Buffer>;
};

const SKILLS_INDEX_URL = 'https://redocly.com/.well-known/agent-skills/index.json';
// A skill name becomes a folder name, so it must not lead out of the skills folder.
const SKILL_NAME_PATTERN = /^[a-z0-9-]+$/;
// The limits of a skill folder that redocly.com publishes.
const MAX_SKILL_FILES = 100;
const MAX_SKILL_BYTES = 2 * 1024 * 1024;
const TAR_BLOCK_SIZE = 512;
// Control, format, private-use and unassigned characters, separators other than the ASCII space,
// backslashes and backticks.
const NOT_ALLOWED_PATH_CHARACTER = /[\p{C}\\`]|(?! )\p{Z}/u;
// Lists the extra files that the command installed, so that it can remove them when a newer
// version of the skill does not have them.
const INSTALLED_FILES_LIST = '.redocly-skill-files';

const SHARED_SKILLS_DIR = join('.agents', 'skills');
const SHARED_FOLDER_AGENTS = ['codex', 'cursor', 'copilot', 'gemini', 'opencode'];

const home = homedir();
const claudeHome = process.env.CLAUDE_CONFIG_DIR || join(home, '.claude');
const configHome = process.env.XDG_CONFIG_HOME || join(home, '.config');

// Folder names follow the agent registry of the `skills` CLI (github.com/vercel-labs/skills).
const OWN_FOLDER_AGENTS: OwnFolderAgent[] = [
  { name: 'claude', projectDir: '.claude', homeDir: claudeHome },
  { name: 'windsurf', projectDir: '.windsurf', homeDir: join(home, '.codeium', 'windsurf') },
  { name: 'kiro', projectDir: '.kiro', homeDir: join(home, '.kiro') },
  { name: 'continue', projectDir: '.continue', homeDir: join(home, '.continue') },
  { name: 'roo', projectDir: '.roo', homeDir: join(home, '.roo') },
  { name: 'goose', projectDir: '.goose', homeDir: join(configHome, 'goose') },
  { name: 'junie', projectDir: '.junie', homeDir: join(home, '.junie') },
  { name: 'augment', projectDir: '.augment', homeDir: join(home, '.augment') },
];

export const SKILLS_AGENTS: string[] = [
  ...SHARED_FOLDER_AGENTS,
  ...OWN_FOLDER_AGENTS.map((agent) => agent.name),
  'rovo',
];

export async function handleSkills({ argv }: CommandArgs<SkillsArgv>) {
  if (!argv.list && !argv.global && argv.agent?.includes('rovo')) {
    throw new HandledError('Use --global to install skills for Rovo CLI.');
  }
  const skills = await getSkills(argv['cli-only']);
  if (argv.list) {
    listSkills(skills);
    return;
  }

  const cwd = process.cwd();
  const baseDir = argv.global ? home : cwd;
  const targetDirs = [join(baseDir, SHARED_SKILLS_DIR)];
  for (const agent of OWN_FOLDER_AGENTS) {
    if (!isAgentSelected(agent, argv, cwd)) {
      continue;
    }
    if (argv.global) {
      targetDirs.push(join(agent.homeDir, 'skills'));
    } else {
      targetDirs.push(join(cwd, agent.projectDir, 'skills'));
    }
  }

  const rovoHome = join(home, '.rovo');
  if (argv.global && (argv.agent ? argv.agent.includes('rovo') : existsSync(rovoHome))) {
    targetDirs.push(join(rovoHome, 'skills'));
  }

  let changed = 0;
  const failedSkills = new Set<string>();
  for (const targetDir of targetDirs) {
    const shownDir = argv.global ? targetDir : relative(cwd, targetDir);
    // `lstatSync` sees a broken link, `statSync` follows a working link to its folder.
    const entry = lstatSync(targetDir, { throwIfNoEntry: false });
    const linkTarget = statSync(targetDir, { throwIfNoEntry: false });
    if (entry && !linkTarget?.isDirectory()) {
      logger.warn(`Skipped ${shownDir} because it is not a folder.\n`);
      continue;
    }

    for (const skill of skills) {
      try {
        changed += installSkill(skill, join(targetDir, skill.name), join(shownDir, skill.name));
      } catch (error) {
        failedSkills.add(skill.name);
        logger.warn(
          `Could not install the ${skill.name} skill in ${shownDir}: ${getErrorReason(error)}\n`
        );
      }
    }
  }

  logger.output('\n');
  if (changed === 0 && failedSkills.size === 0) {
    logger.output('All skills are up to date.\n');
  }
  logger.output(
    `Codex, Cursor, GitHub Copilot, Gemini CLI, OpenCode, and other agents read ${SHARED_SKILLS_DIR}.\n`
  );
  if (!argv.agent && targetDirs.length === 1) {
    logger.output(
      'To install for an agent with its own folder, such as Claude Code, run: redocly skills --agent claude\n'
    );
  }
  if (failedSkills.size > 0) {
    throw new HandledError(`Could not install these skills: ${[...failedSkills].join(', ')}.`);
  }
}

function installSkill(skill: Skill, skillDir: string, shownSkillDir: string): number {
  const extraFiles = [...skill.files.keys()].filter((filePath) => filePath !== 'SKILL.md');
  for (const filePath of [INSTALLED_FILES_LIST, ...extraFiles]) {
    if (hasSymbolicLink(skillDir, filePath)) {
      throw new Error(`The path ${filePath} goes through a symbolic link.`);
    }
  }
  // Remove first: on a case-insensitive file system, a stale `Guide.md` is a new `guide.md`.
  let changed = removeStaleFiles(skill, skillDir, shownSkillDir);
  // The list comes before the files, so that a later run can remove what a failed run wrote.
  const listPath = join(skillDir, INSTALLED_FILES_LIST);
  if (extraFiles.length > 0) {
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(listPath, `${extraFiles.join('\n')}\n`, { mode: 0o644 });
  } else {
    rmSync(listPath, { force: true });
  }
  for (const [filePath, content] of skill.files) {
    const targetFile = join(skillDir, filePath);

    let status = 'created';
    let color = green;
    if (existsSync(targetFile)) {
      if (readFileSync(targetFile).equals(content)) {
        status = 'unchanged';
        color = gray;
      } else {
        status = 'updated';
        color = yellow;
      }
    }
    if (status !== 'unchanged') {
      mkdirSync(dirname(targetFile), { recursive: true });
      writeFileSync(targetFile, content, { mode: 0o644 });
      changed++;
    }
    logger.output(`${color(status.padEnd(10))}${join(shownSkillDir, filePath)}\n`);
  }
  return changed;
}

function removeStaleFiles(skill: Skill, skillDir: string, shownSkillDir: string): number {
  const listPath = join(skillDir, INSTALLED_FILES_LIST);
  const installedFiles = existsSync(listPath)
    ? readFileSync(listPath, 'utf-8').split(/\r?\n/).filter(Boolean)
    : [];
  let removed = 0;
  for (const filePath of installedFiles) {
    const staleFile = join(skillDir, filePath);
    if (
      skill.files.has(filePath) ||
      !isSafeSkillPath(filePath) ||
      hasSymbolicLink(skillDir, filePath) ||
      !lstatSync(staleFile, { throwIfNoEntry: false })?.isFile()
    ) {
      continue;
    }
    rmSync(staleFile);
    for (let folder = dirname(staleFile); folder !== skillDir; folder = dirname(folder)) {
      if (readdirSync(folder).length > 0) {
        break;
      }
      rmdirSync(folder);
    }
    removed++;
    logger.output(`${red('removed'.padEnd(10))}${join(shownSkillDir, filePath)}\n`);
  }
  return removed;
}

function hasSymbolicLink(skillDir: string, filePath: string): boolean {
  let path = skillDir;
  for (const segment of filePath.split('/')) {
    path = join(path, segment);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
      return true;
    }
  }
  return false;
}

async function getSkills(cliOnly?: boolean): Promise<Skill[]> {
  const skills: Skill[] = [];
  for (const skillName of bundledSkills) {
    const skillDir = dirname(fileURLToPath(import.meta.resolve(`#skills/${skillName}/SKILL.md`)));
    const files = new Map<string, Buffer>();
    for (const filePath of readdirSync(skillDir, { recursive: true, encoding: 'utf-8' }).sort()) {
      if (statSync(join(skillDir, filePath)).isFile()) {
        files.set(filePath.split(sep).join('/'), readFileSync(join(skillDir, filePath)));
      }
    }
    const description = files
      .get('SKILL.md')
      ?.toString('utf-8')
      .match(/^description: (.*)$/m);
    skills.push({ name: skillName, description: description ? description[1] : '', files });
  }
  if (cliOnly) {
    return skills;
  }

  const websiteSkills = await fetchWebsiteSkills();
  return [...skills, ...websiteSkills];
}

async function fetchWebsiteSkills(): Promise<Skill[]> {
  let entries;
  try {
    const index = JSON.parse((await download(SKILLS_INDEX_URL)).toString('utf-8'));
    if (!Array.isArray(index?.skills)) {
      throw new Error('The list has no skills.');
    }
    entries = index.skills;
  } catch (error) {
    logger.warn(
      `Could not get the list of Redocly skills from ${SKILLS_INDEX_URL}: ${getErrorReason(error)}\n` +
        'The command installs only the Redocly CLI skills.\n\n'
    );
    return [];
  }

  const skills: Skill[] = [];
  const indexOrigin = new URL(SKILLS_INDEX_URL).origin;
  for (const entry of entries) {
    const name = entry?.name;
    if (bundledSkills.includes(name)) {
      continue;
    }
    if (typeof name !== 'string' || !SKILL_NAME_PATTERN.test(name)) {
      logger.warn(
        `Skipped the skill ${JSON.stringify(name)} because its name is not a valid folder name.\n`
      );
      continue;
    }
    const isArchive = entry.type === 'archive';
    if ((entry.type !== 'skill-md' && !isArchive) || typeof entry.url !== 'string') {
      logger.warn(
        `Skipped the ${name} skill because this version of Redocly CLI cannot install it.\n`
      );
      continue;
    }

    let content;
    try {
      const url = new URL(entry.url, SKILLS_INDEX_URL);
      // The command downloads skill files only from redocly.com.
      if (url.origin !== indexOrigin) {
        throw new Error(`The file is not on ${indexOrigin}.`);
      }
      content = await download(url.href, isArchive ? MAX_SKILL_BYTES : Infinity);
    } catch (error) {
      logger.warn(`Could not download the ${name} skill: ${getErrorReason(error)}\n`);
      continue;
    }

    const digest = `sha256:${createHash('sha256').update(content).digest('hex')}`;
    if (digest !== entry.digest) {
      logger.warn(
        `Skipped the ${name} skill because the downloaded file does not match its checksum.\n`
      );
      continue;
    }

    let files;
    try {
      files = isArchive ? readSkillArchive(content) : new Map([['SKILL.md', content]]);
    } catch (error) {
      logger.warn(`Skipped the ${name} skill because ${getErrorReason(error)}\n`);
      continue;
    }
    skills.push({
      name,
      description: typeof entry.description === 'string' ? entry.description : '',
      files,
    });
  }
  return skills;
}

function getErrorReason(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  let reason = error;
  while (reason.cause instanceof Error) {
    reason = reason.cause;
  }
  return reason.message;
}

function readSkillArchive(archive: Buffer): Map<string, Buffer> {
  let tar: Buffer;
  try {
    tar = gunzipSync(archive, { maxOutputLength: 2 * MAX_SKILL_BYTES });
  } catch (error) {
    throw new Error(
      error instanceof Error && 'code' in error && error.code === 'ERR_BUFFER_TOO_LARGE'
        ? 'the archive is larger than 2 MiB unpacked.'
        : 'the archive is not a valid .tar.gz file.'
    );
  }

  const files = new Map<string, Buffer>();
  let unpackedSize = 0;
  let offset = 0;
  while (offset + TAR_BLOCK_SIZE <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK_SIZE);
    if (header.every((byte) => byte === 0)) {
      break;
    }
    const name = readTarField(header, 0, 100);
    // A POSIX ustar header keeps the start of a long path in the prefix field.
    const prefix =
      header.toString('latin1', 257, 263) === 'ustar\0' ? readTarField(header, 345, 155) : '';
    const filePath = prefix ? `${prefix}/${name}` : name;
    const sizeField = readTarField(header, 124, 12).trim();
    const size = parseInt(sizeField, 8);
    const start = offset + TAR_BLOCK_SIZE;
    if (!/^[0-7]+$/.test(sizeField) || start + size > tar.length) {
      throw new Error('the archive is not a valid .tar.gz file.');
    }
    // Type flag `0` (or NUL in old archives) marks a regular file.
    if (header[156] !== 0x30 && header[156] !== 0) {
      throw new Error(`the archive has an entry that is not a file: ${filePath}.`);
    }
    if (!isSafeSkillPath(filePath)) {
      throw new Error(`the archive has a file with a path that is not allowed: ${filePath}.`);
    }
    if (!skillFileExtensions.includes(extname(filePath).toLowerCase())) {
      throw new Error(`the archive has a file with an extension that is not allowed: ${filePath}.`);
    }
    if (files.has(filePath)) {
      throw new Error(`the archive has more than one file with the path ${filePath}.`);
    }
    files.set(filePath, tar.subarray(start, start + size));
    unpackedSize += size;
    if (files.size > MAX_SKILL_FILES) {
      throw new Error(`the archive has more than ${MAX_SKILL_FILES} files.`);
    }
    if (unpackedSize > MAX_SKILL_BYTES) {
      throw new Error('the archive is larger than 2 MiB unpacked.');
    }
    offset = start + Math.ceil(size / TAR_BLOCK_SIZE) * TAR_BLOCK_SIZE;
  }
  if (!files.has('SKILL.md')) {
    throw new Error('the archive has no SKILL.md at its root.');
  }
  checkPathConflicts([...files.keys()]);
  return files;
}

function checkPathConflicts(filePaths: string[]) {
  const spellings = new Map<string, string>();
  for (const filePath of filePaths) {
    const segments = filePath.split('/');
    for (let index = 1; index <= segments.length; index++) {
      const path = segments.slice(0, index).join('/');
      if (index < segments.length && filePaths.includes(path)) {
        throw new Error(`the archive has a file and a folder with the same path: ${path}.`);
      }
      const spelling = spellings.get(path.toLowerCase()) ?? path;
      if (spelling !== path) {
        throw new Error(`the archive has paths that differ only by case: ${spelling} and ${path}.`);
      }
      spellings.set(path.toLowerCase(), path);
    }
  }
}

function readTarField(header: Buffer, start: number, length: number): string {
  const field = header.subarray(start, start + length);
  const end = field.indexOf(0);
  return field.toString('utf-8', 0, end === -1 ? length : end);
}

function isSafeSkillPath(filePath: string): boolean {
  return (
    !NOT_ALLOWED_PATH_CHARACTER.test(filePath) &&
    !win32.isAbsolute(filePath) &&
    filePath.split('/').every((segment) => segment !== '' && !segment.startsWith('.'))
  );
}

async function download(url: string, maxBytes: number = Infinity): Promise<Buffer> {
  const { fetchWithTimeout } = await import('../utils/fetch-with-timeout.js');
  const response = await fetchWithTimeout(url, {
    timeout: DEFAULT_FETCH_TIMEOUT,
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`${url} responded with status ${response.status}.`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error(`${url} is larger than ${maxBytes / 1024 / 1024} MiB.`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function listSkills(skills: Skill[]) {
  const width = Math.min(process.stdout.columns || 80, 100) - 4;
  for (const skill of skills) {
    logger.output(`${bold(cyan(skill.name))}\n`);

    let line = '';
    for (const word of skill.description.split(' ')) {
      if (line && line.length + word.length + 1 > width) {
        logger.output(`    ${line}\n`);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    logger.output(`    ${line}\n\n`);
  }
  logger.output(`To install the skills, run: ${bold('redocly skills')}\n`);
}

function isAgentSelected(agent: OwnFolderAgent, argv: SkillsArgv, cwd: string): boolean {
  if (argv.agent) {
    return argv.agent.includes(agent.name);
  }
  if (existsSync(agent.homeDir)) {
    return true;
  }
  return !argv.global && existsSync(join(cwd, agent.projectDir));
}
