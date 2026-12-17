import { NotSupportedError } from '../../errors.js';
import { collectFindings } from '../../findings.js';
import { builtinGenerators, validateGenerators } from '../index.js';
import { typescriptGenerator } from '../typescript/index.js';
import { zodGenerator } from '../zod/index.js';

describe('builtinGenerators', () => {
  it('registers the sdk generator descriptor', () => {
    expect(builtinGenerators().get('typescript')?.run).toBe(typescriptGenerator);
  });

  it('registers the zod generator descriptor', () => {
    expect(builtinGenerators().get('zod')?.run).toBe(zodGenerator);
  });

  it('has no entry for an unknown generator name', () => {
    expect(builtinGenerators().has('nope')).toBe(false);
  });
});

describe('validateGenerators', () => {
  it('accepts sdk alone', () => {
    expect(() => validateGenerators(['typescript'], {})).not.toThrow();
  });

  it('accepts zod alone — it requires nothing', () => {
    expect(() => validateGenerators(['zod'], {})).not.toThrow();
  });

  it('accepts sdk + tanstack-query with the default error-mode', () => {
    expect(() => validateGenerators(['typescript', 'tanstack-query'], {})).not.toThrow();
  });

  it.each(['tanstack-query', 'transformers', 'swr', 'mock'] as const)(
    'rejects %s without typescript, naming the fix',
    (generator) => {
      expect(() => validateGenerators([generator], {})).toThrow(
        new RegExp(
          `requires the "typescript" generator.*--generator typescript --generator ${generator}`
        )
      );
    }
  );

  it('rejects transformers without --date-type Date (would assign Date to string fields)', () => {
    expect(() => validateGenerators(['typescript', 'transformers'], {})).toThrow(
      /requires --date-type Date .*got "string"/
    );
  });

  it('accepts sdk + transformers with --date-type Date', () => {
    expect(() =>
      validateGenerators(['typescript', 'transformers'], { dateType: 'Date' })
    ).not.toThrow();
  });

  it('rejects --error-mode result for the go, php, and java SDKs (their idiom IS the error mode)', () => {
    for (const language of ['go', 'php', 'java']) {
      expect(() => validateGenerators([language], { errorMode: 'result' })).toThrow(
        /does not support --error-mode "result"/
      );
      // Throw mode — what they actually emit — stays valid.
      expect(() => validateGenerators([language], { errorMode: 'throw' })).not.toThrow();
    }
    // python implements both modes.
    expect(() => validateGenerators(['python'], { errorMode: 'result' })).not.toThrow();
  });

  it('reports each option that a language SDK ignores', async () => {
    // `outputMode` travels beside `emit`, hence the trailing argument.
    const { findings } = await collectFindings(() =>
      validateGenerators(['php'], { runtime: 'inline', argsStyle: 'grouped' }, undefined, 'split')
    );

    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "option-ignored",
          "message": "the "php" generator ignores outputMode — it always emits one self-contained file.",
          "operations": [],
        },
        {
          "kind": "option-ignored",
          "message": "the "php" generator ignores runtime — the runtime is always embedded in the generated file.",
          "operations": [],
        },
        {
          "kind": "option-ignored",
          "message": "the "php" generator ignores argsStyle — inputs follow the target language's own idiom.",
          "operations": [],
        },
      ]
    `);
  });

  it('reports nothing for an option that the user did not set', async () => {
    const { findings } = await collectFindings(() => validateGenerators(['php'], {}));

    expect(findings).toEqual([]);
  });

  it('reports nothing for the typescript generator, which applies every option', async () => {
    const { findings } = await collectFindings(() =>
      validateGenerators(
        ['typescript'],
        { runtime: 'inline', argsStyle: 'grouped' },
        undefined,
        'split'
      )
    );

    expect(findings).toEqual([]);
  });

  it('reports `goPackage` when the go generator is not selected', async () => {
    const { findings } = await collectFindings(() =>
      validateGenerators(['python'], { goPackage: 'mypkg' })
    );

    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "option-ignored",
          "message": "goPackage is ignored — it declares the Go package clause, and no selected generator uses it (add --generator go).",
          "operations": [],
        },
      ]
    `);
  });

  it('reports nothing for `goPackage` when the go generator is one of the selected', async () => {
    const { findings } = await collectFindings(() =>
      validateGenerators(['typescript', 'go'], { goPackage: 'mypkg' })
    );

    expect(findings).toEqual([]);
  });

  it('reports `telemetry` when no selected generator writes a telemetry module', async () => {
    const { findings } = await collectFindings(() =>
      validateGenerators(['zod'], { telemetry: 'on' })
    );

    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "option-ignored",
          "message": "telemetry is ignored — no selected generator writes a telemetry module (add --generator typescript, go, python, or php).",
          "operations": [],
        },
      ]
    `);
  });

  it.each(['typescript', 'go', 'python', 'php'] as const)(
    'reports nothing for `telemetry` with the %s generator',
    async (name) => {
      const { findings } = await collectFindings(() =>
        validateGenerators([name], { telemetry: 'on' })
      );

      expect(findings).toEqual([]);
    }
  );

  it('throws NotSupportedError for an unknown generator name', () => {
    expect(() => validateGenerators(['nope' as never], {})).toThrow(NotSupportedError);
  });
});

describe('swr generator', () => {
  it('is registered and requires typescript', () => {
    const descriptor = builtinGenerators().get('swr');
    expect(descriptor?.run).toBeDefined();
    expect(descriptor?.requires).toContain('typescript');
  });

  it('accepts sdk + swr with the default error-mode', () => {
    expect(() => validateGenerators(['typescript', 'swr'], {})).not.toThrow();
  });
});

describe('mock generator', () => {
  it('is registered and requires typescript', () => {
    expect(builtinGenerators().get('mock')?.requires).toContain('typescript');
  });

  it('validateGenerators accepts sdk + mock', () => {
    expect(() => validateGenerators(['typescript', 'mock'], {})).not.toThrow();
  });
});
