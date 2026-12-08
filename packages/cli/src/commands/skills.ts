import { logger } from '@redocly/openapi-core';
import { bold, cyan, gray, green, yellow } from 'colorette';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';
import { bundledSkills } from '../utils/package.js';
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
  content: string;
};

const SKILLS_INDEX_URL = 'https://redocly.com/.well-known/agent-skills/index.json';
// A skill name becomes a folder name, so it must not lead out of the skills folder.
const SKILL_NAME_PATTERN = /^[a-z0-9-]+$/;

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
];

export async function handleSkills({ argv }: CommandArgs<SkillsArgv>) {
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

  let changed = 0;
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
      const targetFile = join(targetDir, skill.name, 'SKILL.md');
      const shownPath = join(shownDir, skill.name, 'SKILL.md');

      let status = 'created';
      let color = green;
      if (existsSync(targetFile)) {
        if (readFileSync(targetFile, 'utf-8') === skill.content) {
          status = 'unchanged';
          color = gray;
        } else {
          status = 'updated';
          color = yellow;
        }
      }
      if (status !== 'unchanged') {
        mkdirSync(join(targetDir, skill.name), { recursive: true });
        writeFileSync(targetFile, skill.content, 'utf-8');
        changed++;
      }
      logger.output(`${color(status.padEnd(10))}${shownPath}\n`);
    }
  }

  logger.output('\n');
  if (changed === 0) {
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
}

async function getSkills(cliOnly?: boolean): Promise<Skill[]> {
  const skills: Skill[] = [];
  for (const skillName of bundledSkills) {
    const content = readFileSync(
      fileURLToPath(import.meta.resolve(`#skills/${skillName}/SKILL.md`)),
      'utf-8'
    );
    const description = content.match(/^description: (.*)$/m);
    skills.push({ name: skillName, description: description ? description[1] : '', content });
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
    const index = JSON.parse(await download(SKILLS_INDEX_URL));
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
    if (entry.type !== 'skill-md' || typeof entry.url !== 'string') {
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
      content = await download(url.href);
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
    skills.push({
      name,
      description: typeof entry.description === 'string' ? entry.description : '',
      content,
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

async function download(url: string): Promise<string> {
  const { fetchWithTimeout } = await import('../utils/fetch-with-timeout.js');
  const response = await fetchWithTimeout(url, {
    timeout: DEFAULT_FETCH_TIMEOUT,
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`${url} responded with status ${response.status}.`);
  }
  return response.text();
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
