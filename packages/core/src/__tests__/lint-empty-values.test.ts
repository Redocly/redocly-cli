import { outdent } from 'outdent';

import { parseYamlToDocument } from '../../__tests__/utils.js';
import { createConfig } from '../config/index.js';
import { lintDocument } from '../lint.js';
import { BaseResolver } from '../resolve.js';

async function lint(rule: string, source: string, options: Record<string, unknown> = {}) {
  const results = await lintDocument({
    externalRefResolver: new BaseResolver(),
    document: parseYamlToDocument(source, 'cafe.yaml'),
    config: await createConfig({
      rules: { struct: 'error', [rule]: { severity: 'error', ...options } },
    }),
  });

  return results.map(({ ruleId, severity, message, location }) => ({
    ruleId,
    severity,
    message,
    pointer: location[0]?.pointer,
  }));
}

describe('lint with empty values', () => {
  it('no-server-variables-empty-enum: should report an empty item after a filled item in servers', async () => {
    expect(
      await lint(
        'no-server-variables-empty-enum',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          servers:
            - url: https://cafe.example.com
            -
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Server\` (object) but got \`null\`",
          "pointer": "#/servers/1",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('no-server-variables-empty-enum: should report an empty item before a filled item in servers', async () => {
    expect(
      await lint(
        'no-server-variables-empty-enum',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          servers:
            -
            - url: https://cafe.example.com
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Server\` (object) but got \`null\`",
          "pointer": "#/servers/0",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('operation-tag-defined: should report an empty item after a filled item in tags', async () => {
    expect(
      await lint(
        'operation-tag-defined',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            - name: Drinks
            -
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Tag\` (object) but got \`null\`",
          "pointer": "#/tags/1",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('operation-tag-defined: should report an empty item before a filled item in tags', async () => {
    expect(
      await lint(
        'operation-tag-defined',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            -
            - name: Drinks
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Tag\` (object) but got \`null\`",
          "pointer": "#/tags/0",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('tags-alphabetical: should report an empty item after a filled item in tags', async () => {
    expect(
      await lint(
        'tags-alphabetical',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            - name: Drinks
            -
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Tag\` (object) but got \`null\`",
          "pointer": "#/tags/1",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('tags-alphabetical: should report an empty item before a filled item in tags', async () => {
    expect(
      await lint(
        'tags-alphabetical',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            -
            - name: Drinks
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Tag\` (object) but got \`null\`",
          "pointer": "#/tags/0",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('spec-no-invalid-tag-parents: should not crash on an empty item in tags', async () => {
    expect(
      await lint(
        'spec-no-invalid-tag-parents',
        outdent`
          openapi: 3.2.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            -
            - name: Drinks
              parent: Menu
            - name: Menu
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`Tag\` (object) but got \`null\`",
          "pointer": "#/tags/0",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('no-server-variables-empty-enum: should not crash on an empty server variable', async () => {
    expect(
      await lint(
        'no-server-variables-empty-enum',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          servers:
            - url: https://{region}.cafe.example.com
              variables:
                region:
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`ServerVariable\` (object) but got \`null\`",
          "pointer": "#/servers/0/variables/region",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('no-server-variables-empty-enum: should not crash when enum is a map', async () => {
    expect(
      await lint(
        'no-server-variables-empty-enum',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          servers:
            - url: https://{region}.cafe.example.com
              variables:
                region:
                  default: eu
                  enum:
                    eu: Europe
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`array\` but got \`object\`.",
          "pointer": "#/servers/0/variables/region/enum",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('no-server-variables-empty-enum: should not crash when enum is a number', async () => {
    expect(
      await lint(
        'no-server-variables-empty-enum',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          servers:
            - url: https://{region}.cafe.example.com
              variables:
                region:
                  default: eu
                  enum: 1
        `
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "Expected type \`array\` but got \`integer\`.",
          "pointer": "#/servers/0/variables/region/enum",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });

  it('tags-alphabetical: should not crash on a tag without a name', async () => {
    expect(
      await lint(
        'tags-alphabetical',
        outdent`
          openapi: 3.1.0
          info:
            title: Cafe
            version: 1.0.0
          paths: {}
          tags:
            - name: Drinks
            - description: Food
        `,
        { ignoreCase: true }
      )
    ).toMatchInlineSnapshot(`
      [
        {
          "message": "The field \`name\` must be present on this level.",
          "pointer": "#/tags/1",
          "ruleId": "struct",
          "severity": "error",
        },
      ]
    `);
  });
});
