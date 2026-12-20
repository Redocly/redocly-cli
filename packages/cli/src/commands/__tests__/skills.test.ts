import { HandledError, logger } from '@redocly/openapi-core';
import { createHash, randomBytes } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import type * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type * as url from 'node:url';
import { gzipSync } from 'node:zlib';
import { fetch, Response } from 'undici';
import type * as undici from 'undici';

import { bundledSkills } from '../../utils/package.js';
import type { CommandArgs } from '../../wrapper.js';
import { handleSkills, type SkillsArgv } from '../skills.js';

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, writeFileSync: vi.fn(actual.writeFileSync) };
});

vi.mock('node:url', async (importOriginal) => {
  const actual = await importOriginal<typeof url>();
  return { ...actual, fileURLToPath: vi.fn(actual.fileURLToPath) };
});

const SITE = 'https://redocly.com/.well-known/agent-skills';
const WEBSITE_SKILL = '---\nname: website-skill\ndescription: A skill from the website.\n---\n';

function sha256(content: string | Buffer) {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`;
}

type ArchiveEntry = { path: string; content?: string; type?: string };

function createArchive(entries: ArchiveEntry[]): Buffer {
  const blocks: Buffer[] = [];
  for (const { path, content = '', type = '0' } of entries) {
    const data = Buffer.from(content);
    const header = Buffer.alloc(512);
    header.write(path, 0);
    header.write('0000644\0', 100);
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write(type, 156);
    header.write('ustar\x0000', 257);
    header.fill(' ', 148, 156);
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

function archiveEntry(name: string, archive: Buffer) {
  return {
    name,
    type: 'archive',
    description: 'A skill folder with extra files.',
    url: `${SITE}/${name}.tar.gz`,
    digest: sha256(archive),
  };
}

function serve(files: Record<string, string | Buffer>) {
  vi.mocked(fetch).mockImplementation(async (url) => {
    const file = files[String(url)];
    return new Response(file, { status: file === undefined ? 404 : 200 });
  });
}

function serveSkills(entries: object[], skillFiles: Record<string, string | Buffer>) {
  serve({ [`${SITE}/index.json`]: JSON.stringify({ skills: entries }), ...skillFiles });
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
        name: 'zip-skill',
        type: 'zip',
        description: 'A skill in a format that the command cannot install.',
        url: `${SITE}/zip-skill.zip`,
        digest: sha256('zip'),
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
    serve(files);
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
      ['Skipped the zip-skill skill because this version of Redocly CLI cannot install it.\n'],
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

  it('reports that all skills are up to date when nothing changed', async () => {
    await runSkills({ 'cli-only': true });
    expect(process.stdout.write).not.toHaveBeenCalledWith('All skills are up to date.\n');

    await runSkills({ 'cli-only': true });
    expect(process.stdout.write).toHaveBeenCalledWith('All skills are up to date.\n');
  });

  it('makes no network request with --cli-only', async () => {
    await runSkills({ 'cli-only': true });

    expect(fetch).not.toHaveBeenCalled();
    expect(readdirSync(join(project, '.agents/skills')).sort()).toEqual(BUNDLED_SKILLS);
  });

  it('installs every file of a bundled skill folder', async () => {
    const fixture = join(project, 'fixture');
    mkdirSync(join(fixture, 'references'), { recursive: true });
    writeFileSync(join(fixture, 'SKILL.md'), '---\nname: recheck-lint\n---\n');
    writeFileSync(join(fixture, 'references/guide.md'), 'guide');
    const actual = await vi.importActual<typeof url>('node:url');
    vi.mocked(fileURLToPath).mockImplementation((href) =>
      String(href).endsWith('/skills/recheck-lint/SKILL.md')
        ? join(fixture, 'SKILL.md')
        : actual.fileURLToPath(href)
    );
    await runSkills({ 'cli-only': true, agent: ['claude'] });

    for (const skillsDir of ['.agents/skills', '.claude/skills']) {
      expect(readdirSync(join(project, skillsDir, 'recheck-lint'), { recursive: true })).toEqual(
        expect.arrayContaining(['SKILL.md', 'references', join('references', 'guide.md')])
      );
      expect(
        readFileSync(join(project, skillsDir, 'recheck-lint/references/guide.md'), 'utf-8')
      ).toBe('guide');
    }
  });

  it('warns and installs the other skills when it cannot write the files of one skill', async () => {
    const actual = await vi.importActual<typeof fs>('node:fs');
    vi.mocked(writeFileSync).mockImplementation((file, ...rest) => {
      if (String(file).includes('website-skill')) {
        throw new Error('EINVAL: invalid argument');
      }
      actual.writeFileSync(file, ...rest);
    });
    const warn = vi.spyOn(logger, 'warn');

    await expect(runSkills({})).rejects.toThrow(
      new HandledError('Could not install these skills: website-skill.')
    );
    expect(warn).toHaveBeenCalledWith(
      'Could not install the website-skill skill in .agents/skills: EINVAL: invalid argument\n'
    );
    expect(process.stdout.write).not.toHaveBeenCalledWith('All skills are up to date.\n');
    for (const skill of BUNDLED_SKILLS) {
      expect(existsSync(join(project, '.agents/skills', skill, 'SKILL.md'))).toBe(true);
    }
    expect(existsSync(join(project, '.agents/skills/website-skill/SKILL.md'))).toBe(false);
  });

  describe('archive skills', () => {
    const SKILL = '---\nname: archive-skill\ndescription: A skill folder.\n---\n';

    it('installs the skill folder from the archive', async () => {
      const archive = createArchive([
        { path: 'SKILL.md', content: SKILL },
        { path: 'images/diagram.PNG', content: 'png' },
        { path: 'images/Zoë-diagram.png', content: 'png' },
        { path: 'references/guide.md', content: 'guide' },
        { path: 'references/with space.md', content: 'space' },
        { path: 'references/指南.md', content: 'guide' },
      ]);
      serveSkills([archiveEntry('archive-skill', archive)], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      const warn = vi.spyOn(logger, 'warn');
      await runSkills({ agent: ['claude'] });

      expect(warn).not.toHaveBeenCalled();
      for (const skillsDir of ['.agents/skills', '.claude/skills']) {
        const skillDir = join(project, skillsDir, 'archive-skill');
        expect(readFileSync(join(skillDir, 'SKILL.md'), 'utf-8')).toBe(SKILL);
        expect(readFileSync(join(skillDir, 'images/diagram.PNG'), 'utf-8')).toBe('png');
        expect(readFileSync(join(skillDir, 'references/guide.md'), 'utf-8')).toBe('guide');
        for (const filePath of [
          'images/Zoë-diagram.png',
          'references/with space.md',
          'references/指南.md',
        ]) {
          expect(existsSync(join(skillDir, filePath))).toBe(true);
        }
      }
      expect(process.stdout.write).toHaveBeenCalledWith(
        expect.stringContaining('.agents/skills/archive-skill/references/guide.md')
      );
    });

    it('removes the extra files that a newer version of the skill does not have', async () => {
      const userFile = join(project, '.agents/skills/archive-skill/notes.md');
      const installVersion = async (entry: object, skillFiles: Record<string, string | Buffer>) => {
        serveSkills([entry], skillFiles);
        await runSkills({});
      };

      const first = createArchive([
        { path: 'SKILL.md', content: SKILL },
        { path: 'references/a.md', content: 'a' },
        { path: 'references/old/b.md', content: 'b' },
      ]);
      await installVersion(archiveEntry('archive-skill', first), {
        [`${SITE}/archive-skill.tar.gz`]: first,
      });
      writeFileSync(userFile, 'mine');

      const second = createArchive([
        { path: 'SKILL.md', content: SKILL },
        { path: 'references/a.md', content: 'a' },
      ]);
      await installVersion(archiveEntry('archive-skill', second), {
        [`${SITE}/archive-skill.tar.gz`]: second,
      });
      const skillDir = join(project, '.agents/skills/archive-skill');
      expect(existsSync(join(skillDir, 'references/a.md'))).toBe(true);
      expect(existsSync(join(skillDir, 'references/old'))).toBe(false);

      await installVersion(
        {
          name: 'archive-skill',
          type: 'skill-md',
          url: `${SITE}/archive-skill/SKILL.md`,
          digest: sha256(SKILL),
        },
        { [`${SITE}/archive-skill/SKILL.md`]: SKILL }
      );
      expect(readdirSync(skillDir).sort()).toEqual(['SKILL.md', 'notes.md']);
      expect(readFileSync(userFile, 'utf-8')).toBe('mine');
    });

    it('keeps a file that a newer version of the skill renames only by case', async () => {
      const install = async (archive: Buffer) => {
        serveSkills([archiveEntry('archive-skill', archive)], {
          [`${SITE}/archive-skill.tar.gz`]: archive,
        });
        await runSkills({});
      };
      await install(
        createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/Guide.md', content: 'old' },
        ])
      );
      await install(
        createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/guide.md', content: 'new' },
        ])
      );

      const referencesDir = join(project, '.agents/skills/archive-skill/references');
      expect(readdirSync(referencesDir)).toEqual(['guide.md']);
      expect(readFileSync(join(referencesDir, 'guide.md'), 'utf-8')).toBe('new');
    });

    it('removes on a later run the files that a failed install wrote', async () => {
      const actual = await vi.importActual<typeof fs>('node:fs');
      vi.mocked(writeFileSync).mockImplementation((file, ...rest) => {
        if (String(file).endsWith('b.md')) {
          throw new Error('EINVAL: invalid argument');
        }
        actual.writeFileSync(file, ...rest);
      });
      const first = createArchive([
        { path: 'SKILL.md', content: SKILL },
        { path: 'references/a.md', content: 'a' },
        { path: 'references/b.md', content: 'b' },
      ]);
      serveSkills([archiveEntry('archive-skill', first)], {
        [`${SITE}/archive-skill.tar.gz`]: first,
      });
      await expect(runSkills({})).rejects.toThrow(HandledError);
      const skillDir = join(project, '.agents/skills/archive-skill');
      expect(existsSync(join(skillDir, 'references/a.md'))).toBe(true);

      const second = createArchive([{ path: 'SKILL.md', content: SKILL }]);
      serveSkills([archiveEntry('archive-skill', second)], {
        [`${SITE}/archive-skill.tar.gz`]: second,
      });
      await runSkills({});

      expect(readdirSync(skillDir)).toEqual(['SKILL.md']);
    });

    it('removes only regular files inside the skill folder that the list file names', async () => {
      const outsideFile = join(project, 'outside.md');
      writeFileSync(outsideFile, 'mine');
      const archive = createArchive([
        { path: 'SKILL.md', content: SKILL },
        { path: 'references/a.md', content: 'a' },
      ]);
      serveSkills([archiveEntry('archive-skill', archive)], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      await runSkills({});
      const skillDir = join(project, '.agents/skills/archive-skill');
      mkdirSync(join(skillDir, 'folder.md'));
      writeFileSync(join(skillDir, 'no\u00a0break.md'), 'mine');
      writeFileSync(
        join(skillDir, '.redocly-skill-files'),
        [
          'references/a.md',
          '../../../outside.md',
          outsideFile,
          'folder.md',
          'no\u00a0break.md',
          '',
        ].join('\n')
      );
      await runSkills({});

      expect(readFileSync(outsideFile, 'utf-8')).toBe('mine');
      expect(existsSync(join(skillDir, 'folder.md'))).toBe(true);
      expect(existsSync(join(skillDir, 'no\u00a0break.md'))).toBe(true);
      expect(existsSync(join(skillDir, 'references/a.md'))).toBe(true);
    });

    function installArchive(entries: ArchiveEntry[], argv: SkillsArgv = {}) {
      const archive = createArchive([{ path: 'SKILL.md', content: SKILL }, ...entries]);
      serveSkills([archiveEntry('archive-skill', archive)], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      return runSkills(argv);
    }

    it('does not remove a listed file in a linked folder', async () => {
      const outsideDir = join(project, 'outside');
      mkdirSync(outsideDir);
      writeFileSync(join(outsideDir, 'b.md'), 'mine');
      await installArchive([{ path: 'references/a.md', content: 'a' }]);
      const skillDir = join(project, '.agents/skills/archive-skill');
      symlinkSync(outsideDir, join(skillDir, 'linked'));
      writeFileSync(join(skillDir, '.redocly-skill-files'), 'references/a.md\nlinked/b.md\n');
      const warn = vi.spyOn(logger, 'warn');
      await installArchive([{ path: 'references/a.md', content: 'a' }]);

      expect(warn).not.toHaveBeenCalled();
      expect(readFileSync(join(outsideDir, 'b.md'), 'utf-8')).toBe('mine');
    });

    it.each([
      {
        problem: 'a file path that is a symbolic link',
        path: 'references/guide.md',
        link: (outsideDir: string, skillDir: string) => {
          mkdirSync(join(skillDir, 'references'), { recursive: true });
          symlinkSync(join(outsideDir, 'file.md'), join(skillDir, 'references/guide.md'));
        },
      },
      {
        problem: 'a folder on the way that is a symbolic link',
        path: 'references/guide.md',
        link: (outsideDir: string, skillDir: string) => {
          mkdirSync(skillDir, { recursive: true });
          symlinkSync(outsideDir, join(skillDir, 'references'));
        },
      },
      {
        problem: 'a list file that is a symbolic link',
        path: '.redocly-skill-files',
        link: (outsideDir: string, skillDir: string) => {
          mkdirSync(skillDir, { recursive: true });
          symlinkSync(join(outsideDir, 'file.md'), join(skillDir, '.redocly-skill-files'));
        },
      },
    ])('does not write through $problem', async ({ path, link }) => {
      const outsideDir = join(project, 'outside');
      mkdirSync(outsideDir);
      writeFileSync(join(outsideDir, 'file.md'), 'mine');
      link(outsideDir, join(project, '.agents/skills/archive-skill'));
      const warn = vi.spyOn(logger, 'warn');

      await expect(
        installArchive([{ path: 'references/guide.md', content: 'guide' }])
      ).rejects.toThrow(new HandledError('Could not install these skills: archive-skill.'));
      expect(warn).toHaveBeenCalledWith(
        `Could not install the archive-skill skill in .agents/skills: The path ${path} goes through a symbolic link.\n`
      );
      expect(readdirSync(outsideDir)).toEqual(['file.md']);
      expect(readFileSync(join(outsideDir, 'file.md'), 'utf-8')).toBe('mine');
      expect(existsSync(join(project, '.agents/skills/redocly-cli/SKILL.md'))).toBe(true);
    });

    it('installs and removes files when the skills folder and the skill folder are links', async () => {
      const claudeSkillsDir = join(project, 'claude-skills');
      const sharedSkillDir = join(project, 'shared-skill');
      mkdirSync(claudeSkillsDir);
      mkdirSync(sharedSkillDir);
      mkdirSync(join(project, '.claude'));
      symlinkSync(claudeSkillsDir, join(project, '.claude/skills'));
      mkdirSync(join(project, '.agents/skills'), { recursive: true });
      symlinkSync(sharedSkillDir, join(project, '.agents/skills/archive-skill'));

      await installArchive(
        [
          { path: 'references/a.md', content: 'a' },
          { path: 'references/old/b.md', content: 'b' },
        ],
        { agent: ['claude'] }
      );
      await installArchive([{ path: 'references/a.md', content: 'a' }], { agent: ['claude'] });

      for (const skillDir of [join(claudeSkillsDir, 'archive-skill'), sharedSkillDir]) {
        expect(readdirSync(skillDir, { recursive: true }).sort()).toEqual([
          '.redocly-skill-files',
          'SKILL.md',
          'references',
          join('references', 'a.md'),
        ]);
      }
    });

    it('reads a list file with CRLF line ends', async () => {
      await installArchive([
        { path: 'references/a.md', content: 'a' },
        { path: 'references/b.md', content: 'b' },
      ]);
      const skillDir = join(project, '.agents/skills/archive-skill');
      writeFileSync(
        join(skillDir, '.redocly-skill-files'),
        'references/a.md\r\nreferences/b.md\r\n'
      );
      await installArchive([{ path: 'references/a.md', content: 'a' }]);

      expect(readdirSync(join(skillDir, 'references'))).toEqual(['a.md']);
    });

    it.each([
      {
        problem: 'a path with ..',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/../../evil.md' },
        ]),
        reason: 'the archive has a file with a path that is not allowed: references/../../evil.md.',
      },
      {
        problem: 'an absolute path',
        archive: createArchive([{ path: 'SKILL.md', content: SKILL }, { path: '/tmp/evil.md' }]),
        reason: 'the archive has a file with a path that is not allowed: /tmp/evil.md.',
      },
      {
        problem: 'a tab',
        archive: createArchive([{ path: 'SKILL.md', content: SKILL }, { path: 'a\tb.md' }]),
        reason: 'the archive has a file with a path that is not allowed: a\tb.md.',
      },
      {
        problem: 'a no-break space',
        archive: createArchive([{ path: 'SKILL.md', content: SKILL }, { path: 'a\u00a0b.md' }]),
        reason: 'the archive has a file with a path that is not allowed: a\u00a0b.md.',
      },
      {
        problem: 'a backtick',
        archive: createArchive([{ path: 'SKILL.md', content: SKILL }, { path: 'a`b.md' }]),
        reason: 'the archive has a file with a path that is not allowed: a`b.md.',
      },
      {
        problem: 'a hidden file',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/.hidden.md' },
        ]),
        reason: 'the archive has a file with a path that is not allowed: references/.hidden.md.',
      },
      {
        problem: 'a symbolic link',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'link.md', type: '2' },
        ]),
        reason: 'the archive has an entry that is not a file: link.md.',
      },
      {
        problem: 'an extension outside the list',
        archive: createArchive([{ path: 'SKILL.md', content: SKILL }, { path: 'scripts/run.sh' }]),
        reason: 'the archive has a file with an extension that is not allowed: scripts/run.sh.',
      },
      {
        problem: 'too many files',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          ...Array.from({ length: 100 }, (_, index) => ({ path: `references/${index}.md` })),
        ]),
        reason: 'the archive has more than 100 files.',
      },
      {
        problem: 'too many bytes',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/large.md', content: 'a'.repeat(2 * 1024 * 1024) },
        ]),
        reason: 'the archive is larger than 2 MiB unpacked.',
      },
      {
        problem: 'no SKILL.md at the root',
        archive: createArchive([{ path: 'archive-skill/SKILL.md', content: SKILL }]),
        reason: 'the archive has no SKILL.md at its root.',
      },
      {
        problem: 'a file and a folder with the same path',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/a.md' },
          { path: 'references/a.md/b.md' },
        ]),
        reason: 'the archive has a file and a folder with the same path: references/a.md.',
      },
      {
        problem: 'two paths that differ only in case',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'references/Guide.md' },
          { path: 'references/guide.md' },
        ]),
        reason:
          'the archive has paths that differ only by case: references/Guide.md and references/guide.md.',
      },
      {
        problem: 'two folders that differ only in case',
        archive: createArchive([
          { path: 'SKILL.md', content: SKILL },
          { path: 'References/a.md' },
          { path: 'references/b.md' },
        ]),
        reason: 'the archive has paths that differ only by case: References and references.',
      },
      {
        problem: 'more than 4 MiB of zeros',
        archive: gzipSync(Buffer.alloc(4 * 1024 * 1024 + 1)),
        reason: 'the archive is larger than 2 MiB unpacked.',
      },
      {
        problem: 'bytes that are not gzip',
        archive: Buffer.from('not an archive'),
        reason: 'the archive is not a valid .tar.gz file.',
      },
    ])('refuses an archive with $problem', async ({ archive, reason }) => {
      serveSkills([archiveEntry('archive-skill', archive)], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      const warn = vi.spyOn(logger, 'warn');
      await runSkills({});

      expect(warn).toHaveBeenCalledWith(`Skipped the archive-skill skill because ${reason}\n`);
      expect(existsSync(join(project, '.agents/skills/archive-skill'))).toBe(false);
      expect(existsSync(join(project, '.agents/skills/redocly-cli/SKILL.md'))).toBe(true);
    });

    it('checks the digest before it reads the archive', async () => {
      const archive = createArchive([{ path: '../evil.md' }]);
      serveSkills([{ ...archiveEntry('archive-skill', archive), digest: sha256('other') }], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      const warn = vi.spyOn(logger, 'warn');
      await runSkills({});

      expect(warn).toHaveBeenCalledWith(
        'Skipped the archive-skill skill because the downloaded file does not match its checksum.\n'
      );
      expect(existsSync(join(project, '.agents/skills/archive-skill'))).toBe(false);
    });

    it('does not download an archive larger than 2 MiB', async () => {
      const archive = randomBytes(2 * 1024 * 1024 + 1);
      serveSkills([archiveEntry('archive-skill', archive)], {
        [`${SITE}/archive-skill.tar.gz`]: archive,
      });
      const warn = vi.spyOn(logger, 'warn');
      await runSkills({});

      expect(warn).toHaveBeenCalledWith(
        `Could not download the archive-skill skill: ${SITE}/archive-skill.tar.gz is larger than 2 MiB.\n`
      );
      expect(existsSync(join(project, '.agents/skills/archive-skill'))).toBe(false);
    });
  });
});

describe.each(bundledSkills)('the bundled %s skill', (skill) => {
  const skillDir = join(import.meta.dirname, '../../../../../.claude/skills', skill);
  const filePaths = readdirSync(skillDir, { recursive: true, encoding: 'utf-8' })
    .filter((filePath) => !statSync(join(skillDir, filePath)).isDirectory())
    .map((filePath) => filePath.split(sep).join('/'));
  const skillFile = readFileSync(join(skillDir, 'SKILL.md'), 'utf-8');

  // One AI client cuts a preloaded skill body at 24,000 bytes.
  it('has a SKILL.md body of at most 24,000 bytes', () => {
    const body = skillFile.replace(/^---\n[\s\S]*?\n---\n/, '');

    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(24_000);
  });

  it('links only to files in the skill folder', () => {
    const prose = skillFile.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '');
    const relativeLinks = [...prose.matchAll(/\]\(([^)\s]+)\)/g)]
      .map(([, link]) => link.split('#')[0])
      .filter((link) => link && !/^[a-z][a-z\d+.-]*:/i.test(link));
    const brokenLinks = relativeLinks.filter((link) => !filePaths.includes(posix.normalize(link)));

    expect(brokenLinks).toEqual([]);
  });

  it('obeys the limits of a skill folder that redocly.com publishes', () => {
    const totalBytes = filePaths.reduce(
      (sum, filePath) => sum + lstatSync(join(skillDir, filePath)).size,
      0
    );

    expect(filePaths.length).toBeLessThanOrEqual(100);
    expect(totalBytes).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(
      filePaths.filter(
        (filePath) =>
          !lstatSync(join(skillDir, filePath)).isFile() ||
          filePath.split('/').some((segment) => segment.startsWith('.')) ||
          Buffer.byteLength(filePath) > 100 ||
          !['.md', '.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(
            extname(filePath).toLowerCase()
          )
      )
    ).toEqual([]);
  });
});
