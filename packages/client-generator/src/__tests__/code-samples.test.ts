import { bundle, createConfig, makeDocumentFromString, parseYaml } from '@redocly/openapi-core';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outdent } from 'outdent';

import { generateClient } from '../index.js';
import type { GenerateClientOptions } from '../types.js';

const SPEC = outdent`
  openapi: 3.1.0
  info: { title: t, version: '1' }
  servers: [{ url: https://api.example.com }]
  paths:
    /pets:
      get:
        operationId: listPets
        responses:
          '200':
            description: ok
            content:
              application/json:
                schema:
                  type: object
                  properties:
                    items: { type: array, items: { type: string } }
`;

type Overlay = {
  overlay: string;
  actions: Array<{ target: string; update: Record<string, unknown> }>;
};

/** The content of the generated files, by their path. */
async function generate(
  description: string,
  options: Partial<GenerateClientOptions> = {}
): Promise<Record<string, string>> {
  const { files } = await generateClient({
    api: makeDocumentFromString(description, 'openapi.yaml'),
    outputFileName: 'client.ts',
    ...options,
  });
  return Object.fromEntries(files.map(({ path, content }) => [path, content]));
}

describe('codeSamples', () => {
  it('emits an OpenAPI Overlay of x-codeSamples collected from generators that implement sample()', async () => {
    const files = await generate(SPEC, { codeSamples: true });

    expect(files['client.code-samples.yaml']).toMatchInlineSnapshot(`
      "overlay: 1.0.0
      info:
        title: Code samples for t
        version: '1'
      actions:
        - target: $.paths['/pets'].get
          update:
            x-codeSamples:
              - lang: typescript
                label: TypeScript SDK
                source: |
                  import { listPets } from './client.js';

                  const result = await listPets();
      "
    `);
  });

  it('imports the module each generator actually writes, not a hardcoded name', async () => {
    // A snippet that imports `client` is wrong for every stem the languages rewrite:
    // `openapi.client.ts` becomes `openapi_client.py`, and Go qualifies with `goPackage`.
    const files = await generate(SPEC, {
      outputFileName: 'openapi.client.ts',
      generators: ['typescript', 'python', 'go', 'php', 'java'],
      goPackage: 'cafe',
      codeSamples: true,
    });

    const overlay = parseYaml(files['openapi.client.code-samples.yaml']) as Overlay;
    const samples = overlay.actions[0].update['x-codeSamples'] as Array<Record<string, string>>;
    const sourceOf = (lang: string) => samples.find((sample) => sample.lang === lang)!.source;
    expect(sourceOf('typescript')).toContain("from './openapi.client.js'");
    expect(sourceOf('python')).toContain('from openapi_client import Client');
    expect(sourceOf('php')).toContain("require 'openapi.client.php'");
    expect(sourceOf('go')).toContain('cafe.New(cafe.Config{})');
    expect(sourceOf('java')).toContain('new OpenapiClient(new OpenapiClient.Config())');
  });

  it('emits targets that the bundle command applies, including quoted and referenced path items', async () => {
    const description = outdent`
      openapi: 3.1.0
      info: { title: t, version: '1' }
      paths:
        /pets:
          $ref: '#/components/pathItems/Pets'
        /animals:
          $ref: '#/components/pathItems/Pets'
        /o'clock:
          get:
            operationId: getTime
            responses: { '200': { description: ok } }
      components:
        pathItems:
          Pets:
            get:
              operationId: listPets
              responses: { '200': { description: ok } }
    `;
    const files = await generate(description, { codeSamples: true });
    // The bundler reads the description and the overlay from disk.
    const dir = await mkdtemp(join(tmpdir(), 'code-samples-bundle-'));
    try {
      await writeFile(join(dir, 'openapi.yaml'), description);
      await writeFile(join(dir, 'client.code-samples.yaml'), files['client.code-samples.yaml']);

      const { bundle: result, problems } = await bundle({
        ref: join(dir, 'openapi.yaml'),
        config: await createConfig({}),
        overlays: [join(dir, 'client.code-samples.yaml')],
      });

      expect(problems).toEqual([]);
      const { paths, components } = result.parsed as {
        paths: Record<string, { get: Record<string, unknown> }>;
        components: { pathItems: Record<string, { get: Record<string, unknown> }> };
      };
      // Overlays don't follow `$ref`s, so the samples go where the path item is declared, once.
      expect(components.pathItems.Pets.get['x-codeSamples']).toHaveLength(1);
      expect(paths["/o'clock"].get['x-codeSamples']).toHaveLength(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects a generator that emits the path of the code samples file', async () => {
    const overlayWriter = {
      name: 'overlay-writer',
      run: () => [{ path: 'client.code-samples.yaml', content: 'overlay: 1.0.0\n' }],
    };

    await expect(
      generate(SPEC, {
        codeSamples: true,
        customGenerators: [overlayWriter],
        generators: ['typescript', 'overlay-writer'],
      })
    ).rejects.toThrow('Generator conflict: client.code-samples.yaml');
  });

  it('emits no overlay file when codeSamples is off', async () => {
    const files = await generate(SPEC);

    expect(Object.keys(files)).toEqual(['client.ts']);
  });
});
