import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  type ProjectRoot,
  projectRootFor,
  readFileInProjectRoot,
  resolvePathInProjectRoot,
  resolveProjectRoot,
  writeFileInProjectRoot,
} from '../project-root.js';

let tempDir: string; // holds `project` (the root) and `outside`
let projectDir: string;
let outsideDir: string;
let root: ProjectRoot;

beforeEach(() => {
  // The real path, so that an expected path is equal to a resolved one.
  tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recheck-project-root-')));
  projectDir = path.join(tempDir, 'project');
  outsideDir = path.join(tempDir, 'outside');
  fs.mkdirSync(path.join(projectDir, 'docs'), { recursive: true });
  fs.mkdirSync(outsideDir);
  fs.writeFileSync(path.join(projectDir, 'docs', 'page.md'), '# Page\n');
  fs.writeFileSync(path.join(outsideDir, 'secret.md'), '# Secret\n');
  root = resolveProjectRoot(projectDir);
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('resolvePathInProjectRoot', () => {
  it('finds a file inside the root and gives its real path', () => {
    fs.symlinkSync(path.join('docs', 'page.md'), path.join(projectDir, 'relative.md'));
    fs.symlinkSync(path.join(projectDir, 'docs', 'page.md'), path.join(projectDir, 'absolute.md'));
    fs.symlinkSync(path.join('..', 'docs', 'page.md'), path.join(projectDir, 'docs', 'up.md'));
    const found = { status: 'found', realPath: path.join(projectDir, 'docs', 'page.md') };

    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'docs', 'page.md'))).toEqual(found);
    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'relative.md'))).toEqual(found);
    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'absolute.md'))).toEqual(found);
    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'docs', 'up.md'))).toEqual(found);
  });

  it('reports a path that does not exist inside the root as missing', () => {
    const missingPath = path.join(projectDir, 'docs', 'no', 'such', 'page.md');

    expect(resolvePathInProjectRoot(root, missingPath).status).toBe('missing');
  });

  it('gives the same result for a path outside the root with and without a file there', () => {
    for (const outsidePath of [
      path.join(projectDir, '..', 'outside', 'secret.md'),
      path.join(projectDir, '..', 'outside', 'missing.md'),
      path.join(outsideDir, 'secret.md'),
    ]) {
      expect(resolvePathInProjectRoot(root, outsidePath).status).toBe('outside-root');
    }
  });

  it('gives the same result for a symbolic link that leaves the root with and without its target', () => {
    fs.symlinkSync(path.join(outsideDir, 'secret.md'), path.join(projectDir, 'to-file.md'));
    fs.symlinkSync(path.join(outsideDir, 'missing.md'), path.join(projectDir, 'to-missing.md'));
    fs.symlinkSync(outsideDir, path.join(projectDir, 'to-folder'));
    fs.symlinkSync(path.join(tempDir, 'no-folder'), path.join(projectDir, 'to-no-folder'));

    for (const linkedPath of [
      path.join(projectDir, 'to-file.md'),
      path.join(projectDir, 'to-missing.md'),
      path.join(projectDir, 'to-folder', 'secret.md'),
      path.join(projectDir, 'to-folder', 'missing.md'),
      path.join(projectDir, 'to-no-folder', 'secret.md'),
    ]) {
      expect(resolvePathInProjectRoot(root, linkedPath).status).toBe('outside-root');
    }
  });

  it('gives the same result for a link that leaves the root through a second link and a `..` part', () => {
    // The system follows `sub` first, so `sub/../secret.md` is `outside/secret.md`.
    fs.mkdirSync(path.join(outsideDir, 'nested'));
    fs.symlinkSync(path.join(outsideDir, 'nested'), path.join(projectDir, 'docs', 'sub'));
    // Not `path.join`, which removes the `..` part.
    const linkText = ['sub', '..', 'secret.md'].join(path.sep);
    fs.symlinkSync(linkText, path.join(projectDir, 'docs', 'probe.md'));
    const probePath = path.join(projectDir, 'docs', 'probe.md');

    expect(resolvePathInProjectRoot(root, probePath).status).toBe('outside-root');
    fs.rmSync(path.join(outsideDir, 'secret.md'));
    expect(resolvePathInProjectRoot(root, probePath).status).toBe('outside-root');
  });

  it('gives the same result for a link that leaves the root and comes back, with and without the folder outside', () => {
    const linkText = [
      '..',
      '..',
      'outside',
      'nested',
      '..',
      '..',
      'project',
      'docs',
      'page.md',
    ].join(path.sep);
    fs.symlinkSync(linkText, path.join(projectDir, 'docs', 'back.md'));
    const backPath = path.join(projectDir, 'docs', 'back.md');

    expect(resolvePathInProjectRoot(root, backPath).status).toBe('outside-root');
    fs.mkdirSync(path.join(outsideDir, 'nested'));
    expect(resolvePathInProjectRoot(root, backPath).status).toBe('outside-root');
  });

  it('reports a broken symbolic link that points inside the root as missing', () => {
    fs.symlinkSync(path.join('docs', 'gone.md'), path.join(projectDir, 'broken.md'));
    // A chain: the first link points to the second one, which is broken.
    fs.symlinkSync('broken.md', path.join(projectDir, 'chain.md'));

    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'broken.md')).status).toBe(
      'missing'
    );
    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'chain.md')).status).toBe(
      'missing'
    );
  });

  it('reports a loop of symbolic links as missing', () => {
    fs.symlinkSync('second.md', path.join(projectDir, 'first.md'));
    fs.symlinkSync('first.md', path.join(projectDir, 'second.md'));

    expect(resolvePathInProjectRoot(root, path.join(projectDir, 'first.md')).status).toBe(
      'missing'
    );
  });

  it('accepts a root that is given through a symbolic link', () => {
    const linkedProjectDir = path.join(tempDir, 'linked-project');
    fs.symlinkSync(projectDir, linkedProjectDir);
    const linkedRoot = resolveProjectRoot(linkedProjectDir);

    expect(
      resolvePathInProjectRoot(linkedRoot, path.join(linkedProjectDir, 'docs', 'page.md')).status
    ).toBe('found');
    expect(
      resolvePathInProjectRoot(linkedRoot, path.join(projectDir, 'docs', 'page.md')).status
    ).toBe('found');
    expect(
      resolvePathInProjectRoot(linkedRoot, path.join(linkedProjectDir, 'docs', 'gone.md')).status
    ).toBe('missing');
    expect(resolvePathInProjectRoot(linkedRoot, path.join(outsideDir, 'secret.md')).status).toBe(
      'outside-root'
    );
  });

  it('finds nothing in a root that does not exist', () => {
    const noRoot = resolveProjectRoot(path.join(tempDir, 'no-project'));

    expect(
      resolvePathInProjectRoot(noRoot, path.join(tempDir, 'no-project', 'page.md')).status
    ).toBe('missing');
    expect(resolvePathInProjectRoot(noRoot, path.join(outsideDir, 'secret.md')).status).toBe(
      'outside-root'
    );
  });
});

describe('readFileInProjectRoot', () => {
  it('reads a file inside the root and refuses a symbolic link that leaves it', async () => {
    fs.symlinkSync(path.join(outsideDir, 'secret.md'), path.join(projectDir, 'leak.md'));

    expect(await readFileInProjectRoot(root, path.join(projectDir, 'docs', 'page.md'))).toBe(
      '# Page\n'
    );
    await expect(readFileInProjectRoot(root, path.join(projectDir, 'leak.md'))).rejects.toThrow(
      `the file is outside the project root "${projectDir}"`
    );
  });

  it('does not read through a symbolic link that a `..` part hides', async () => {
    // The system resolves `to-folder/../secret.md` to `outside/secret.md`, not to
    // `project/secret.md`, which is what the path looks like.
    fs.mkdirSync(path.join(outsideDir, 'nested'));
    fs.symlinkSync(path.join(outsideDir, 'nested'), path.join(projectDir, 'to-folder'));
    const hiddenPath = `${projectDir}${path.sep}to-folder${path.sep}..${path.sep}secret.md`;
    expect(fs.readFileSync(hiddenPath, 'utf8')).toBe('# Secret\n');

    await expect(readFileInProjectRoot(root, hiddenPath)).rejects.toThrow('ENOENT');
  });
});

describe('writeFileInProjectRoot', () => {
  it('writes the file that readFileInProjectRoot reads, also for a path with a hidden link', async () => {
    fs.mkdirSync(path.join(outsideDir, 'nested'));
    fs.writeFileSync(path.join(outsideDir, 'page.md'), '# Outside\n');
    fs.writeFileSync(path.join(projectDir, 'page.md'), '# Inside\n');
    fs.symlinkSync(path.join(outsideDir, 'nested'), path.join(projectDir, 'to-folder'));
    const hiddenPath = `${projectDir}${path.sep}to-folder${path.sep}..${path.sep}page.md`;
    expect(await readFileInProjectRoot(root, hiddenPath)).toBe('# Inside\n');

    await writeFileInProjectRoot(root, hiddenPath, '# Fixed\n');

    expect(fs.readFileSync(path.join(projectDir, 'page.md'), 'utf8')).toBe('# Fixed\n');
    expect(fs.readFileSync(path.join(outsideDir, 'page.md'), 'utf8')).toBe('# Outside\n');
  });

  it('does not write through a symbolic link that leaves the root', async () => {
    fs.symlinkSync(path.join(outsideDir, 'secret.md'), path.join(projectDir, 'leak.md'));
    fs.symlinkSync(path.join(outsideDir, 'new.md'), path.join(projectDir, 'new.md'));

    await expect(
      writeFileInProjectRoot(root, path.join(projectDir, 'leak.md'), 'changed')
    ).rejects.toThrow(`the file is outside the project root "${projectDir}"`);
    await expect(
      writeFileInProjectRoot(root, path.join(projectDir, 'new.md'), 'changed')
    ).rejects.toThrow(`the file is outside the project root "${projectDir}"`);
    expect(fs.readFileSync(path.join(outsideDir, 'secret.md'), 'utf8')).toBe('# Secret\n');
    expect(fs.existsSync(path.join(outsideDir, 'new.md'))).toBe(false);
  });
});

describe('projectRootFor', () => {
  const configDir = path.resolve('/project/docs');

  it('returns the config folder when every linted path is inside it', () => {
    expect(projectRootFor(configDir, [])).toBe(configDir);
    expect(projectRootFor(configDir, [path.join(configDir, 'guides', 'a.md'), configDir])).toBe(
      configDir
    );
  });

  it('returns the closest folder that holds the config folder and every linted path', () => {
    expect(projectRootFor(configDir, [path.resolve('/project/cookbook')])).toBe(
      path.resolve('/project')
    );
    expect(
      projectRootFor(configDir, [path.resolve('/project/cookbook'), path.resolve('/other/a.md')])
    ).toBe(path.resolve('/'));
  });

  it('does not treat a sibling with a shared prefix as inside the config folder', () => {
    expect(projectRootFor(configDir, [path.resolve('/project/docs-old/a.md')])).toBe(
      path.resolve('/project')
    );
  });

  it('does not make the root wider when a linked folder above the project gives it two names', () => {
    // `linked/project` and `project` are one folder.
    fs.symlinkSync(tempDir, path.join(outsideDir, 'linked'));
    const linkedProjectDir = path.join(outsideDir, 'linked', 'project');

    expect(projectRootFor(linkedProjectDir, [path.join(projectDir, 'docs')])).toBe(
      linkedProjectDir
    );
    // The linted files use the second name, so the root has it too.
    expect(projectRootFor(projectDir, [path.join(linkedProjectDir, 'docs')])).toBe(
      linkedProjectDir
    );
  });

  it('does not make the root wider for a linted symbolic link that leaves the config folder', () => {
    fs.symlinkSync(path.join(outsideDir, 'secret.md'), path.join(projectDir, 'docs', 'leak.md'));
    fs.symlinkSync(outsideDir, path.join(projectDir, 'linked-docs'));

    expect(
      projectRootFor(projectDir, [
        path.join(projectDir, 'docs', 'leak.md'),
        path.join(projectDir, 'linked-docs'),
      ])
    ).toBe(projectDir);
  });
});
