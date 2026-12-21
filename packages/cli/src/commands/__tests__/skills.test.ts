import { logger } from '@redocly/openapi-core';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetch, Response } from 'undici';
import type * as undici from 'undici';

import type { CommandArgs } from '../../wrapper.js';
import { handleSkills, type SkillsArgv } from '../skills.js';

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

const SITE = 'https://redocly.com/.well-known/agent-skills';
const WEBSITE_SKILL = '---\nname: website-skill\ndescription: A skill from the website.\n---\n';

function sha256(content: string) {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`;
}

// The files that the fake redocly.com serves.
const files: Record<string, string> = {
  [`${SITE}/index.json`]: JSON.stringify({
    skills: [
      {
        name: 'website-skill',
        type: 'skill-md',
        description: 'A skill from the website.',
        url: `${SITE}/website-skill/SKILL.md`,
        digest: sha256(WEBSITE_SKILL),
      },
      {
        name: 'redocly-cli',
        type: 'skill-md',
        description: 'The website copy of a bundled skill.',
        url: `${SITE}/redocly-cli/SKILL.md`,
        digest: sha256('website copy'),
      },
      {
        name: '../outside',
        type: 'skill-md',
        description: 'A name that leads out of the skills folder.',
        url: `${SITE}/website-skill/SKILL.md`,
        digest: sha256(WEBSITE_SKILL),
      },
      {
        name: 'other-site-skill',
        type: 'skill-md',
        description: 'A skill on another site.',
        url: 'https://example.com/website-skill/SKILL.md',
        digest: sha256(WEBSITE_SKILL),
      },
      {
        name: 'changed-skill',
        type: 'skill-md',
        description: 'A skill whose file does not match its checksum.',
        url: `${SITE}/changed-skill/SKILL.md`,
        digest: sha256('old content'),
      },
      {
        name: 'archive-skill',
        type: 'archive',
        description: 'A skill in a format that the command cannot install.',
        url: `${SITE}/archive-skill.zip`,
        digest: sha256('archive'),
      },
    ],
  }),
  [`${SITE}/website-skill/SKILL.md`]: WEBSITE_SKILL,
  [`${SITE}/redocly-cli/SKILL.md`]: 'website copy',
  [`${SITE}/changed-skill/SKILL.md`]: 'new content',
  'https://example.com/website-skill/SKILL.md': WEBSITE_SKILL,
};

const BUNDLED_SKILLS = ['recheck-config', 'recheck-lint', 'redocly-cli', 'redocly-lint-rules'];

describe('handleSkills', () => {
  let project: string;

  function runSkills(argv: SkillsArgv) {
    // An empty `agent` list keeps the agent folders of this machine out of the test.
    return handleSkills({ argv: { agent: [], ...argv } } as CommandArgs<SkillsArgv>);
  }

  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), 'skills-project-'));
    vi.spyOn(process, 'cwd').mockReturnValue(project);
    vi.mocked(fetch).mockImplementation(async (url) => {
      const file = files[String(url)];
      return new Response(file, { status: file === undefined ? 404 : 200 });
    });
  });

  afterEach(() => {
    rmSync(project, { recursive: true, force: true });
  });

  it('installs the website skills next to the bundled skills', async () => {
    const warn = vi.spyOn(logger, 'warn');
    await runSkills({});

    expect(readdirSync(project)).toEqual(['.agents']);
    expect(readdirSync(join(project, '.agents'))).toEqual(['skills']);
    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual([
      ...BUNDLED_SKILLS,
      'website-skill',
    ]);
    expect(readFileSync(join(project, '.agents/skills/website-skill/SKILL.md'), 'utf-8')).toBe(
      WEBSITE_SKILL
    );
    expect(readFileSync(join(project, '.agents/skills/redocly-cli/SKILL.md'), 'utf-8')).toContain(
      'name: redocly-cli'
    );
    expect(warn.mock.calls).toEqual([
      ['Skipped the skill "../outside" because its name is not a valid folder name.\n'],
      ['Could not download the other-site-skill skill: The file is not on https://redocly.com.\n'],
      [
        'Skipped the changed-skill skill because the downloaded file does not match its checksum.\n',
      ],
      ['Skipped the archive-skill skill because this version of Redocly CLI cannot install it.\n'],
    ]);
    for (const url of [`${SITE}/index.json`, `${SITE}/website-skill/SKILL.md`]) {
      expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: 'error' }));
    }
  });

  it('installs the bundled skills when redocly.com is not available', async () => {
    const proxyError = new Error('Proxy response (407) !== 200 when HTTP Tunneling');
    vi.mocked(fetch).mockRejectedValue(
      new TypeError('fetch failed', {
        cause: new Error('Request was cancelled.', { cause: proxyError }),
      })
    );
    const warn = vi.spyOn(logger, 'warn');
    await runSkills({});

    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual(BUNDLED_SKILLS);
    expect(warn).toHaveBeenCalledWith(
      `Could not get the list of Redocly skills from ${SITE}/index.json: ${proxyError.message}\n` +
        'The command installs only the Redocly CLI skills.\n\n'
    );
  });

  it('warns when the list of skills has no skills', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}'));
    const warn = vi.spyOn(logger, 'warn');
    await runSkills({});

    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual(BUNDLED_SKILLS);
    expect(warn).toHaveBeenCalledWith(
      `Could not get the list of Redocly skills from ${SITE}/index.json: The list has no skills.\n` +
        'The command installs only the Redocly CLI skills.\n\n'
    );
  });

  it('makes no network request with --cli-only', async () => {
    await runSkills({ 'cli-only': true });

    expect(fetch).not.toHaveBeenCalled();
    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual(BUNDLED_SKILLS);
  });
});
