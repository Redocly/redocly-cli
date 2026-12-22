import { collectFindings } from '../../findings.js';
import { GENERATOR_VERSION } from '../compatibility.js';
import { resolveGenerators } from '../resolve.js';
import type { CustomGenerator } from '../types.js';

const noopRun = () => [];

describe('resolveGenerators', () => {
  it('passes built-in names through unchanged', async () => {
    const { selected, registry } = await resolveGenerators(['typescript', 'zod']);
    expect(selected).toEqual(['typescript', 'zod']);
    expect(registry.has('typescript')).toBe(true);
    expect(registry.has('zod')).toBe(true);
  });

  it("keeps a registered generator's declared options schema", async () => {
    const custom: CustomGenerator = {
      name: 'route-map',
      run: noopRun,
      options: { type: 'object', properties: { exportName: { type: 'string' } } },
    };
    const { registry } = await resolveGenerators(['route-map'], [custom]);
    expect(registry.get('route-map')?.options).toEqual(custom.options);
  });

  it('keeps the docs and notApplicable hooks — an ejected generator exports both', async () => {
    // Dropping either makes an ejected generator quietly do less than the built-in it
    // replaced: `--docs` writes no page, ignored options stop warning.
    const docs = noopRun;
    const custom: CustomGenerator = {
      name: 'route-map',
      run: noopRun,
      docs,
      notApplicable: { importExt: 'it emits no imports' },
    };
    const { registry } = await resolveGenerators(['route-map'], [custom]);
    expect(registry.get('route-map')?.docs).toBe(docs);
    expect(registry.get('route-map')?.notApplicable).toEqual({
      importExt: 'it emits no imports',
    });
  });

  it('registers an inline custom generator and selects it by name', async () => {
    const custom: CustomGenerator = { name: 'route-map', run: noopRun };
    const { selected, registry } = await resolveGenerators(['typescript', 'route-map'], [custom]);
    expect(selected).toEqual(['typescript', 'route-map']);
    expect(registry.get('route-map')?.run).toBe(noopRun);
  });

  it('pulls in a generator prerequisite instead of failing on it', async () => {
    // `--generator cli` alone should produce a working, validating CLI.
    const { selected } = await resolveGenerators(['cli']);
    expect(selected).toContain('cli');
    expect(selected).toContain('typescript');
    expect(selected).toContain('zod');
    // A prerequisite runs BEFORE the generator that needs it.
    expect(selected.indexOf('typescript')).toBeLessThan(selected.indexOf('cli'));
    // An explicit selection is not duplicated or reordered away.
    const explicit = await resolveGenerators(['typescript', 'zod', 'cli']);
    expect(explicit.selected).toEqual(['typescript', 'zod', 'cli']);
  });

  it('accepts a generator whose requiresGenerator range covers the running version', async () => {
    const [major, minor] = GENERATOR_VERSION.split('.');
    const covering: CustomGenerator = {
      name: 'ok',
      run: noopRun,
      requiresGenerator: `^${major}.${minor}.0`,
    };
    await expect(resolveGenerators(['ok'], [covering])).resolves.toBeTruthy();

    // A generator written against a newer toolkit than this CLI ships.
    const ahead: CustomGenerator = {
      name: 'ahead',
      run: noopRun,
      requiresGenerator: `>=${Number(major) + 1}.0.0`,
    };
    await expect(resolveGenerators(['ahead'], [ahead])).rejects.toThrow(
      new RegExp(
        `"ahead" needs @redocly/client-generator >=${Number(major) + 1}\\.0\\.0.*this CLI ships ${GENERATOR_VERSION}`,
        's'
      )
    );

    // A generator pinned to a toolkit older than the one running: update the generator.
    const behind: CustomGenerator = { name: 'behind', run: noopRun, requiresGenerator: '0.0.1' };
    await expect(resolveGenerators(['behind'], [behind])).rejects.toThrow(/eject-generator/);

    // An unreadable range is rejected as such — never guessed at.
    const vague: CustomGenerator = { name: 'vague', run: noopRun, requiresGenerator: '1.x || 2' };
    await expect(resolveGenerators(['vague'], [vague])).rejects.toThrow(
      /requiresGenerator "1.x \|\| 2", which is not a range we read/
    );

    // No declaration keeps friction-free authoring — accepted as current.
    const undeclared: CustomGenerator = { name: 'bare', run: noopRun };
    await expect(resolveGenerators(['bare'], [undeclared])).resolves.toBeTruthy();
  });

  it('registers an inline custom that is available (for requires) but not selected', async () => {
    const custom: CustomGenerator = { name: 'extra', run: noopRun };
    const { selected, registry } = await resolveGenerators(['typescript'], [custom]);
    expect(selected).toEqual(['typescript']);
    expect(registry.has('extra')).toBe(true);
  });

  it('a custom generator may take over a built-in name (ejected generators shadow their origin)', async () => {
    const custom: CustomGenerator = { name: 'python', run: noopRun, sample: () => undefined };
    const { result, findings } = collectFindings(() => resolveGenerators(['python'], [custom]));
    const { selected, registry } = await result;
    expect(selected).toEqual(['python']);
    expect(registry.get('python')?.run).toBe(noopRun);
    expect(typeof registry.get('python')?.sample).toBe('function');
    expect(findings).toEqual([
      {
        kind: 'generator-replaced',
        message: 'custom generator "python" takes over the built-in generator of the same name.',
        operations: [],
      },
    ]);
  });

  it('selects the prerequisite that a custom generator declares, before the generator', async () => {
    const custom: CustomGenerator = { name: 'route-map', run: noopRun, requires: ['typescript'] };
    const { selected } = await resolveGenerators(['route-map'], [custom]);
    expect(selected).toEqual(['typescript', 'route-map']);
  });

  it('rejects two custom generators with the same name', async () => {
    const a: CustomGenerator = { name: 'dup', run: noopRun };
    const b: CustomGenerator = { name: 'dup', run: noopRun };
    await expect(resolveGenerators(['dup'], [a, b])).rejects.toThrow(/collides/);
  });

  it('rejects an invalid inline custom generator (missing run)', async () => {
    const bad = { name: 'broken' } as unknown as CustomGenerator;
    await expect(resolveGenerators(['broken'], [bad])).rejects.toThrow(/Invalid custom generator/);
  });
});
