import { BaseResolver, makeDocumentFromString, type Document } from '@redocly/openapi-core';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { outdent } from 'outdent';

import { collectFindings, collectGeneratedFiles } from '../generate.js';
import { generateClient } from '../index.js';
import type { ApiModel } from '../intermediate-representation/index.js';

function model(): ApiModel {
  return {
    title: 'T',
    version: '1',
    serverUrl: 'https://x',
    services: [{ name: 'Default', operations: [] }],
    schemas: [],
    securitySchemes: [],
  };
}

async function readDescription(path: string): Promise<Document> {
  const document = await new BaseResolver().resolveDocument(null, path, true);
  if (document instanceof Error) throw document;
  return document;
}

const PING = makeDocumentFromString(
  outdent`
    openapi: 3.0.3
    info:
      title: Tiny
      version: 1.0.0
    paths:
      /ping:
        get:
          operationId: ping
          responses:
            '200':
              description: OK
              content:
                application/json:
                  schema: { type: string }
  `,
  '/api.yaml'
);

describe('collectGeneratedFiles', () => {
  it('returns the files of the selected generator', () => {
    const files = collectGeneratedFiles(model(), {
      outputFileName: 'api.ts',
      outputMode: 'single',
      emit: {},
      generators: ['typescript'],
    });
    expect(files.map((file) => file.path)).toEqual(['api.ts']);
  });

  it('throws when two generators emit the same path', () => {
    expect(() =>
      collectGeneratedFiles(model(), {
        outputFileName: 'api.ts',
        outputMode: 'single',
        emit: {},
        generators: ['typescript', 'typescript'],
      })
    ).toThrow(/already emitted/);
  });

  it.each(['/out/api.ts', 'out/api.ts', 'out\\api.ts', '', '.', '..'])(
    'rejects the output file name %j, which is not the name of a file',
    (outputFileName) => {
      expect(() =>
        collectGeneratedFiles(model(), {
          outputFileName,
          outputMode: 'single',
          emit: {},
          generators: ['typescript'],
        })
      ).toThrow(`outputFileName must be a file name without a folder, got "${outputFileName}"`);
    }
  );

  // Mock fixtures and the files of the split mode go there.
  it('accepts a generated file in a folder under the output folder', () => {
    const registry = new Map([
      ['nested', { run: () => [{ path: 'fixtures/data.json', content: '{}' }] }],
    ]);
    expect(
      collectGeneratedFiles(model(), {
        outputFileName: 'api.ts',
        outputMode: 'single',
        emit: {},
        generators: ['nested'],
        registry,
      })[0].path
    ).toBe('fixtures/data.json');
  });

  it('rejects a run() result that is not an array of { path, content } files', () => {
    for (const bad of [undefined, 'files', [{ path: '', content: 'x' }], [{ path: 'a' }]]) {
      const registry = new Map([['broken', { run: () => bad as never }]]);
      expect(() =>
        collectGeneratedFiles(model(), {
          outputFileName: 'api.ts',
          outputMode: 'single',
          emit: {},
          generators: ['broken'],
          registry,
        })
      ).toThrow(/Generator "broken" failed: run\(\) must return/);
    }
  });

  it('supports outputMode: split with no schemas (only the entry file)', () => {
    const files = collectGeneratedFiles(model(), {
      outputFileName: 'api.ts',
      outputMode: 'split',
      emit: {},
      generators: ['typescript'],
    });
    // No schemas in the model → only the entry file.
    expect(files.map((f) => f.path)).toEqual(['api.ts']);
    expect(files[0].content).toContain('// ─── Embedded runtime');
  });

  it('reports its findings to `collectFindings`', async () => {
    const registry = new Map([['silent', { run: () => [] }]]);

    const { result, findings } = await collectFindings(() =>
      collectGeneratedFiles(model(), {
        outputFileName: 'api.ts',
        outputMode: 'single',
        emit: { docs: true },
        generators: ['silent'],
        registry,
      })
    );

    expect(result).toEqual([]);
    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "option-ignored",
          "message": "docs is on, but no selected generator writes documentation (silent).",
          "operations": [],
        },
      ]
    `);
  });
});

describe('generateClient', () => {
  it('returns the files with paths relative to the entry file', async () => {
    const { files } = await generateClient({
      api: PING,
      outputFileName: 'api.ts',
      generators: ['typescript', 'zod'],
      runtime: 'module',
    });

    expect(files.map((file) => file.path)).toMatchInlineSnapshot(`
      [
        "api.ts",
        "runtime/types.ts",
        "runtime/errors.ts",
        "runtime/url.ts",
        "runtime/parse.ts",
        "runtime/retry.ts",
        "runtime/send.ts",
        "runtime/create-client.ts",
        "runtime/factory.ts",
        "api.zod.ts",
      ]
    `);
  });

  it('returns the operations of the description with their names in the client', async () => {
    const { operations } = await generateClient({ api: PING, outputFileName: 'api.ts' });

    expect(operations).toEqual([{ id: 'ping', name: 'ping' }]);
  });

  it('names the schemas of another file of a description that is not bundled', async () => {
    const { files, problems } = await generateClient({
      api: await readDescription(
        fileURLToPath(new URL('../../../../resources/cafe-split/cafe.yaml', import.meta.url))
      ),
      outputFileName: 'client.ts',
    });

    expect(problems).toEqual([]);
    expect(files[0].content).toContain('export type ListMenuItemsResult = MenuItemList;');
  });

  it('reports a struct problem at its place in the file that holds it', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'client-generator-'));
    try {
      writeFileSync(
        join(folder, 'openapi.yaml'),
        outdent`
          openapi: 3.0.3
          info:
            title: Tiny
            version: 1.0.0
          paths:
            /ping:
              $ref: ./ping.yaml
        `
      );
      writeFileSync(
        join(folder, 'ping.yaml'),
        outdent`
          get:
            operationId: ping
            parameters: none
            responses:
              '200':
                description: OK
        `
      );

      const { files, problems } = await generateClient({
        api: await readDescription(join(folder, 'openapi.yaml')),
        outputFileName: 'api.ts',
      });

      expect(files).toEqual([]);
      expect(problems).toMatchObject([
        {
          ruleId: 'struct',
          message: 'Expected type `ParameterList` (array) but got `string`',
          location: [
            { pointer: '#/get/parameters', source: { absoluteRef: join(folder, 'ping.yaml') } },
          ],
        },
      ]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('returns the struct problems and no files for an invalid description', async () => {
    const document = makeDocumentFromString(
      outdent`
        openapi: 3.0.3
        info:
          title: Tiny
          version: 1.0.0
        paths:
          /ping:
            get:
              operationId: ping
              parameters: none
              responses:
                '200':
                  description: OK
      `,
      '/api.yaml'
    );

    const { files, problems } = await generateClient({ api: document, outputFileName: 'api.ts' });

    expect(files).toEqual([]);
    expect(problems).toMatchObject([
      {
        ruleId: 'struct',
        severity: 'error',
        message: 'Expected type `ParameterList` (array) but got `string`',
        location: [{ pointer: '#/paths/~1ping/get/parameters' }],
      },
    ]);
  });

  it('returns the findings of the run', async () => {
    const document = makeDocumentFromString(
      outdent`
        openapi: 3.1.0
        info: { title: Repeated, version: 1.0.0 }
        paths:
          /things/{id}:
            get:
              operationId: getThing
              parameters:
                - { name: id, in: path, required: true, schema: { type: string } }
                - { name: id, in: query, required: false, schema: { type: integer } }
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema: { type: object }
      `,
      '/api.yaml'
    );

    const { findings } = await generateClient({ api: document, outputFileName: 'client.ts' });

    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "name-changed",
          "message": "operation "getThing" uses "id" in more than one parameter location. Every SDK sends both, and the SDKs whose methods take one argument per parameter give the later one a suffixed name — rename it in the description to choose the name yourself.",
          "operations": [
            "getThing",
          ],
        },
      ]
    `);
  });

  it('rejects a generator name that is not registered', async () => {
    await expect(
      generateClient({
        api: PING,
        outputFileName: 'api.ts',
        generators: ['./tools/response-map.ts'],
      })
    ).rejects.toThrow('Unknown generator: ./tools/response-map.ts');
  });

  it('rejects a folder in outputFileName', async () => {
    await expect(
      generateClient({
        api: PING,
        outputFileName: '/out/api.ts',
      })
    ).rejects.toThrow('outputFileName must be a file name without a folder, got "/out/api.ts"');
  });

  it('bakes the setup source into the client', async () => {
    const { files } = await generateClient({
      api: PING,
      outputFileName: 'client.ts',
      setupSource: `export default { config: { serverUrl: 'https://baked.example.com' } };`,
    });

    expect(files[0].content).toContain('https://baked.example.com');
  });

  it('emits the result shape when errorMode is `result`', async () => {
    const withResult = await generateClient({
      api: PING,
      outputFileName: 'result.ts',
      errorMode: 'result',
    });
    expect(withResult.files[0].content).toContain('errorMode: "result"');
    expect(withResult.files[0].content).toContain('result: Result<PingResult, unknown>;');

    const withThrow = await generateClient({ api: PING, outputFileName: 'throw.ts' });
    expect(withThrow.files[0].content).not.toContain('errorMode: "result"');
    expect(withThrow.files[0].content).toContain('result: PingResult;');
  });

  it('passes the pagination config through to the emitter', async () => {
    const document = makeDocumentFromString(
      outdent`
        openapi: 3.0.3
        info:
          title: Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              operationId: listOrders
              parameters:
                - { name: cursor, in: query, schema: { type: string } }
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          orders:
                            type: array
                            items: { type: string }
                          nextCursor: { type: string }
      `,
      '/api.yaml'
    );

    const { files } = await generateClient({
      api: document,
      outputFileName: 'paginated.ts',
      pagination: {
        style: 'cursor',
        cursorParam: 'cursor',
        nextCursor: '/nextCursor',
        items: '/orders',
      },
    });

    const [{ content }] = files;
    expect(content).toContain(
      'pagination: { style: "cursor", param: "cursor", nextCursor: "/nextCursor", items: "/orders" }'
    );
    expect(content).toContain('item: string;');
    // `.pages`/`.items` ride the client method the binding points at.
    expect(content).toContain('export const { listOrders } = client;');
  });

  it('normalizes a Swagger 2.0 document before generating', async () => {
    const document = makeDocumentFromString(
      outdent`
        swagger: '2.0'
        info:
          title: Tiny2
          version: 1.0.0
        host: api.example.com
        basePath: /v1
        schemes: [https]
        consumes: [application/json]
        produces: [application/json]
        paths:
          /items:
            get:
              operationId: listItems
              parameters:
                - { name: page, in: query, required: false, type: integer }
              responses:
                '200':
                  description: ok
                  schema: { $ref: '#/definitions/Item' }
        definitions:
          Item:
            type: object
            properties:
              id: { type: integer }
      `,
      '/api.yaml'
    );

    const { files } = await generateClient({ api: document, outputFileName: 'api2.ts' });

    const [{ content }] = files;
    expect(content).toContain('export const { listItems } = client;');
    expect(content).toContain('export type Item');
    expect(content).toContain('serverUrl: "https://api.example.com/v1"');
  });
});
