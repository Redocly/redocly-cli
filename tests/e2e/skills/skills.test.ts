import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getCommandOutput, getParams } from '../helpers.js';

const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('skills', () => {
  let home: string;
  let project: string;

  // The tests do not reach redocly.com: the unit tests of `skills.ts` cover the website skills.
  function runSkills(args: string[] = []) {
    return getCommandOutput(getParams(indexEntryPoint, ['skills', '--cli-only', ...args]), {
      testPath: project,
      env: {
        HOME: home,
        USERPROFILE: home,
        CLAUDE_CONFIG_DIR: join(home, '.claude'),
        XDG_CONFIG_HOME: join(home, '.config'),
        REDOCLY_TELEMETRY: 'off',
      },
    });
  }

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'skills-home-'));
    project = mkdtempSync(join(tmpdir(), 'skills-project-'));
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  });

  test('installs only into .agents/skills when no agent is detected', () => {
    const listOutput = runSkills(['--list']);
    expect(listOutput).toContain('redocly-lint-rules');
    expect(readdirSync(project)).toEqual([]);

    const output = runSkills();
    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual([
      'recheck-config',
      'recheck-lint',
      'redocly-cli',
      'redocly-lint-rules',
    ]);
    expect(readdirSync(project)).toEqual(['.agents']);
    expect(output).toContain('created   .agents/skills/redocly-cli/SKILL.md');
    expect(output).toContain('redocly skills --agent claude');
  });

  test('adds .claude/skills when Claude Code is installed and keeps other skills on rerun', () => {
    mkdirSync(join(home, '.claude'));
    runSkills();
    expect(existsSync(join(project, '.claude/skills/redocly-cli/SKILL.md'))).toBe(true);

    const teamSkill = join(project, '.claude/skills/team-skill/SKILL.md');
    mkdirSync(join(project, '.claude/skills/team-skill'));
    writeFileSync(teamSkill, 'team');

    const output = runSkills();
    expect(output).not.toContain('created');
    expect(output).not.toContain('updated');
    expect(output).toContain('All skills are up to date.');
    expect(existsSync(teamSkill)).toBe(true);
  });

  test('skips an agent folder when its skills path is a file', () => {
    // Git on Windows checks out the symbolic link `.claude/skills -> ../.agents/skills` as this file.
    mkdirSync(join(project, '.claude'));
    writeFileSync(join(project, '.claude/skills'), '../.agents/skills');

    const output = runSkills(['--agent', 'claude']);
    expect(output).toContain('Skipped .claude/skills because it is not a folder.');
    expect(output).toContain('Exit code: 0');
    expect(readFileSync(join(project, '.claude/skills'), 'utf-8')).toBe('../.agents/skills');
    expect(existsSync(join(project, '.agents/skills/redocly-cli/SKILL.md'))).toBe(true);
  });

  test('lists skills for Rovo CLI without installing them', () => {
    expect(runSkills(['--list', '--agent', 'rovo'])).toContain('redocly-cli');
    expect(readdirSync(project)).toEqual([]);
    expect(readdirSync(home)).toEqual([]);
  });

  test('installs Rovo CLI skills only in the home folder', () => {
    expect(runSkills(['--agent', 'rovo'])).toContain('Use --global');
    expect(readdirSync(project)).toEqual([]);

    runSkills(['--global', '--agent', 'rovo']);
    const skill = 'redocly-cli/SKILL.md';
    expect(readFileSync(join(home, '.rovo/skills', skill), 'utf-8')).toEqual(
      readFileSync(join(home, '.agents/skills', skill), 'utf-8')
    );

    expect(runSkills(['--global'])).toContain(join(home, '.rovo/skills', skill));
    runSkills();
    expect(readdirSync(project)).toEqual(['.agents']);
  });

  test('creates the folder of an agent named with --agent', () => {
    runSkills(['--agent', 'windsurf']);
    expect(existsSync(join(project, '.windsurf/skills/redocly-cli/SKILL.md'))).toBe(true);
    expect(existsSync(join(project, '.agents/skills/redocly-cli/SKILL.md'))).toBe(true);
  });
});
