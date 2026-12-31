import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outdent } from 'outdent';

import { cleanupOutput, getCommandOutput, runCommandResult } from '../helpers.js';

const cli = join(process.cwd(), 'packages/cli/lib/index.js');
const testPath = import.meta.dirname;

describe('merge', () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'redocly-merge-'));
    return () => rmSync(directory, { recursive: true, force: true });
  });

  test('adds test documentation to matching operations and keeps the base schemas', async () => {
    const result = getCommandOutput([cli, 'merge', 'cafe.yaml', 'tests.yaml'], { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('writes new paths and methods to JSON and leaves string examples alone', () => {
    const output = join(directory, 'merged.json');
    const result = runCommandResult(
      'node',
      [cli, 'merge', 'cafe.yaml', 'other.json', '-o', output],
      { testPath }
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    const { paths } = JSON.parse(readFileSync(output, 'utf8'));
    expect(Object.keys(paths['/orders'])).toEqual(['get', 'post', 'delete']);
    expect(paths['/menu'].get.responses['200'].content['application/json'].example).toBe(
      '{"title":"Coffee"}'
    );
  });

  test('decodes recorded JSON for nullable object and array schemas in OpenAPI 3.1', () => {
    const base = join(directory, 'base.yaml');
    const supplement = join(directory, 'tests.yaml');
    const output = join(directory, 'merged.json');
    const header = outdent`
      openapi: 3.1.0
      info: { title: Cafe, version: 1.0.0 }
    `;
    writeFileSync(base, header + '\npaths: {}');
    writeFileSync(
      supplement,
      outdent`
      ${header}
      paths:
        /orders:
          get:
            responses:
              '200':
                description: Orders
                content:
                  application/json:
                    schema: { type: ['null', array], items: { type: integer } }
                    examples:
                      recorded: { value: '[1, 2]' }
                      mismatch: { value: '{}' }
              '400':
                description: Invalid order
                content:
                  application/json:
                    schema: { type: [object, string] }
                    example: '{}'
              '404':
                description: Missing order
                content:
                  application/json:
                    schema: { $ref: '#/components/schemas/Problem' }
                    example: '{"message":"Order not found"}'
      components:
        schemas:
          Problem: { type: [object, 'null'] }
    `
    );

    const result = runCommandResult('node', [cli, 'merge', base, supplement, '-o', output], {
      testPath,
    });
    expect(result.status).toBe(0);
    const { paths } = JSON.parse(readFileSync(output, 'utf8'));
    const responses = paths['/orders'].get.responses;
    const { examples } = responses['200'].content['application/json'];
    expect(examples.recorded.value).toEqual([1, 2]);
    expect(examples.mismatch.value).toBe('{}');
    expect(responses['400'].content['application/json'].example).toBe('{}');
    expect(responses['404'].content['application/json'].example).toEqual({
      message: 'Order not found',
    });
  });

  test('adds schema documentation through references with siblings and keeps inherited values', () => {
    const base = join(directory, 'base.yaml');
    const supplement = join(directory, 'tests.yaml');
    const output = join(directory, 'merged.json');
    writeFileSync(
      base,
      outdent`
      openapi: 3.1.0
      info: { title: Cafe, version: 1.0.0 }
      paths:
        /orders:
          get:
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        cups: { $ref: '#/components/schemas/Count', minimum: 1 }
                        total: { $ref: '#/components/schemas/Total' }
      components:
        schemas:
          Count: { type: integer }
          Total: { $ref: '#/components/schemas/Count', description: Total cups }
    `
    );
    writeFileSync(
      supplement,
      outdent`
      openapi: 3.1.0
      info: { title: Cafe, version: 1.0.0 }
      paths:
        /orders:
          get:
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        cups: { description: Cups per drink, example: 1 }
                        total: { description: Recorded total, examples: [2, 4] }
    `
    );

    const result = runCommandResult('node', [cli, 'merge', base, supplement, '-o', output], {
      testPath,
    });
    expect(result.status).toBe(0);
    const { paths, components } = JSON.parse(readFileSync(output, 'utf8'));
    const { properties } = paths['/orders'].get.responses['200'].content['application/json'].schema;
    expect(properties.cups).toEqual({
      $ref: '#/components/schemas/Count',
      minimum: 1,
      description: 'Cups per drink',
      example: 1,
    });
    expect(properties.total).toEqual({ $ref: '#/components/schemas/Total', examples: [2, 4] });
    expect(components.schemas.Count).toEqual({ type: 'integer' });
    expect(components.schemas.Total.description).toBe('Total cups');
  });

  test('keeps anchors and discriminator mappings pointing to the imported schema on a name clash', () => {
    const base = join(directory, 'base.yaml');
    const supplement = join(directory, 'tests.yaml');
    const output = join(directory, 'merged.json');
    writeFileSync(
      base,
      outdent`
      openapi: 3.2.0
      info: { title: Cafe, version: 1.0.0 }
      paths: {}
      components:
        schemas:
          Problem: { $anchor: problem, type: string }
    `
    );
    writeFileSync(
      supplement,
      outdent`
      openapi: 3.2.0
      info: { title: Cafe, version: 1.0.0 }
      paths:
        /orders:
          get:
            responses:
              '404':
                description: Order not found
                content:
                  application/json:
                    schema:
                      oneOf: [{ $ref: '#problem' }, { $ref: '#/components/schemas/Other' }]
                      discriminator:
                        propertyName: kind
                        mapping: { missing: '#/components/schemas/Problem', other: Other }
                        defaultMapping: Problem
      components:
        schemas:
          Problem: { $anchor: problem, type: object }
          Other: { type: object }
    `
    );

    const result = runCommandResult('node', [cli, 'merge', base, supplement, '-o', output], {
      testPath,
    });
    expect(result.status).toBe(0);
    const { paths, components } = JSON.parse(readFileSync(output, 'utf8'));
    const { schema } = paths['/orders'].get.responses['404'].content['application/json'];
    expect(components.schemas.Problem).toEqual({ $anchor: 'problem', type: 'string' });
    expect(components.schemas['Problem-2']).toEqual({ type: 'object' });
    expect(schema.oneOf[0].$ref).toBe('#/components/schemas/Problem-2');
    expect(schema.discriminator.mapping).toEqual({
      missing: '#/components/schemas/Problem-2',
      other: '#/components/schemas/Other',
    });
    expect(schema.discriminator.defaultMapping).toBe('#/components/schemas/Problem-2');
  });

  test('does not replace the output when the same operation ID names different routes', () => {
    const output = join(directory, 'merged.yaml');
    writeFileSync(output, 'original');
    const result = runCommandResult(
      'node',
      [cli, 'merge', 'cafe.yaml', 'duplicate.yaml', '-o', output],
      { testPath }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('unique `operationId`');
    expect(readFileSync(output, 'utf8')).toBe('original');
  });

  test('refuses to overwrite a file referenced by an input', () => {
    const supplement = join(directory, 'tests.yaml');
    const problem = join(directory, 'Problem.json');
    copyFileSync(join(testPath, 'tests.yaml'), supplement);
    copyFileSync(join(testPath, 'Problem.json'), problem);

    const result = runCommandResult(
      'node',
      [cli, 'merge', 'cafe.yaml', supplement, '-o', problem],
      {
        testPath,
      }
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('different from the input files');
    expect(readFileSync(problem)).toEqual(readFileSync(join(testPath, 'Problem.json')));
  });

  test('rejects different OpenAPI minor versions', () => {
    const supplement = join(directory, 'orders.json');
    const api = JSON.parse(readFileSync(join(testPath, 'other.json'), 'utf8'));
    writeFileSync(supplement, JSON.stringify({ ...api, openapi: '3.1.0' }));

    const result = runCommandResult('node', [cli, 'merge', 'cafe.yaml', supplement], { testPath });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('same OpenAPI major and minor version');
  });
});
