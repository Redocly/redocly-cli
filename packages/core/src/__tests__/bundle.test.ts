import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { outdent } from 'outdent';

import {
  parseYamlToDocument,
  replaceSourceWithRef,
  resolverWithFiles,
  yamlSerializer,
} from '../../__tests__/utils.js';
import { bundleDocument } from '../bundle/bundle-document.js';
import { bundle, bundleFromString } from '../bundle/bundle.js';
import { createConfig, loadConfig } from '../config/index.js';
import type { RawUniversalConfig } from '../config/types.js';
import { AsyncApi2Types, AsyncApi3Types, Oas3Types } from '../index.js';
import { BaseResolver } from '../resolve.js';
import type { OasRef } from '../typings/openapi.js';
import type { Oas3Decorator } from '../visitors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const stringDocument = outdent`
  openapi: 3.0.0
  paths:
    /pet:
      get:
        operationId: get
        parameters:
          - $ref: '#/components/parameters/shared_a'
          - name: get_b
      post:
        operationId: post
        parameters:
          - $ref: '#/components/parameters/shared_a'
  components:
    parameters:
      shared_a:
        name: shared-a
`;

const testDocument = parseYamlToDocument(stringDocument, '');

describe('bundle', () => {
  const fetchMock = vi.fn(() =>
    Promise.resolve({
      ok: true,
      text: () => 'External schema content',
      headers: {
        get: () => '',
      },
    })
  );

  expect.addSnapshotSerializer(yamlSerializer);

  it('change nothing with only internal refs', async () => {
    const { bundle, problems } = await bundleDocument({
      document: testDocument,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({}),
      types: Oas3Types,
    });

    const origCopy = JSON.parse(JSON.stringify(testDocument.parsed));

    expect(problems).toHaveLength(0);
    expect(bundle.parsed).toEqual(origCopy);
  });

  it('should bundle external refs', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs.yaml'),
    });
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('warn');
    expect(problems[0].message).toEqual(
      `Two schemas are referenced with the same name but different content. Renamed first to first-2.`
    );
    expect(res.parsed).toMatchSnapshot();
  });

  it('should bundle external refs under x-query operation (no dereference)', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-x-query.yaml'),
    });

    expect(problems).toHaveLength(0);
    const parsed = res.parsed as any;
    expect(
      parsed.paths['/pet']['x-query'].responses['200'].content['application/json'].schema
    ).toMatchObject({
      $ref: '#/components/schemas/schema-a',
    });
    expect(parsed.components.schemas['schema-a']).toEqual({ type: 'string' });
  });

  it('should bundle external refs and warn for conflicting names', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-conflicting-names.yaml'),
    });
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('warn');
    expect(problems[0].message).toEqual(
      `Two schemas are referenced with the same name but different content. Renamed param-b to param-b-2.`
    );
    expect(res.parsed).toMatchSnapshot();
  });

  it('should bundle external refs and do not show warnings for conflicting names', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-conflicting-names.yaml'),
      componentRenamingConflicts: 'off',
    });
    expect(problems).toHaveLength(0);
  });

  it('should bundle external refs and show errors for conflicting names', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-conflicting-names.yaml'),
      componentRenamingConflicts: 'error',
    });
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('error');
    expect(problems[0].message).toEqual(
      `Two schemas are referenced with the same name but different content. Renamed param-b to param-b-2.`
    );
  });

  it('should bundle external pointer refs and warn for conflicting names', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(
        __dirname,
        'fixtures/refs/openapi-with-external-refs-pointer-conflicting-names.yaml'
      ),
    });
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('warn');
    expect(problems[0].message).toEqual(
      `Two schemas are referenced with the same name but different content. Renamed User to User-2.`
    );
    expect(res.parsed).toMatchSnapshot();
  });

  it('should bundle external pointer refs and do not show warnings for conflicting names', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(
        __dirname,
        'fixtures/refs/openapi-with-external-refs-pointer-conflicting-names.yaml'
      ),
      componentRenamingConflicts: 'off',
    });
    expect(problems).toHaveLength(0);
  });

  it('should report error-severity problems for conflicting pointer ref names', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(
        __dirname,
        'fixtures/refs/openapi-with-external-refs-pointer-conflicting-names.yaml'
      ),
      componentRenamingConflicts: 'error',
    });
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('error');
    expect(problems[0].message).toEqual(
      `Two schemas are referenced with the same name but different content. Renamed User to User-2.`
    );
  });

  it('should keep dotted JSON pointer schema keys and rename conflicting User schemas', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(
        __dirname,
        'fixtures/refs/openapi-bundle-external-schema-names-and-user-conflict.yaml'
      ),
    });

    expect(problems).toHaveLength(0);
    const schemas = (res.parsed as { components: { schemas: Record<string, unknown> } }).components
      .schemas;
    expect(schemas['my.org.User']).toBeDefined();
    expect(schemas['my.User']).toBeDefined();
    expect(res.parsed).toMatchSnapshot();
  });

  it('should dereferenced correctly when used with dereference', async () => {
    const { bundle: res, problems } = await bundleDocument({
      externalRefResolver: new BaseResolver(),
      config: await createConfig({}),
      document: testDocument,
      dereference: true,
      types: Oas3Types,
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should keep the identifiers of schemas when a $dynamicRef can need them', async () => {
    const { bundle: res } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        components:
          schemas:
            Category:
              $id: https://api.cafe.redocly.com/schemas/category
              $dynamicAnchor: category
              type: object
              properties:
                parent:
                  $dynamicRef: '#category'
            MenuItem:
              type: object
              properties:
                category:
                  $ref: '#/components/schemas/Category'
      `),
      dereference: true,
    });

    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          Category:
            $id: https://api.cafe.redocly.com/schemas/category
            $dynamicAnchor: category
            type: object
            properties: &ref_0
              parent:
                $dynamicRef: '#category'
          MenuItem:
            type: object
            properties:
              category:
                $id: https://api.cafe.redocly.com/schemas/category
                $dynamicAnchor: category
                type: object
                properties: *ref_0
    `);
  });

  it('should keep the identifiers of schemas when a $ref to a URL stays', async () => {
    const orderUrl = 'https://api.cafe.redocly.com/schemas/order';
    const externalRefResolver = new BaseResolver();
    externalRefResolver.cache.set(
      orderUrl,
      Promise.resolve(parseYamlToDocument(`$id: ${orderUrl}`, orderUrl))
    );
    const { bundle: res } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        components:
          schemas:
            Order:
              $id: ${orderUrl}
              type: object
            OrderList:
              type: array
              items:
                $ref: ${orderUrl}
      `),
      externalRefResolver,
      dereference: true,
      keepUrlRefs: true,
    });

    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          Order:
            $id: https://api.cafe.redocly.com/schemas/order
            type: object
          OrderList:
            type: array
            items:
              $ref: https://api.cafe.redocly.com/schemas/order
    `);
  });

  it('should omit the identifiers of a schema with another dialect', async () => {
    const { bundle: res } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        components:
          schemas:
            Order:
              $schema: http://json-schema.org/draft-07/schema#
              $id: https://api.cafe.redocly.com/schemas/order
              type: object
      `),
      dereference: true,
    });

    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          Order:
            type: object
    `);
  });

  it('should omit the identifiers of a schema that a decorator replaced with a copy', async () => {
    const copySchema: Oas3Decorator = () => ({
      Schema(schema, ctx) {
        ctx.parent[ctx.key] = { ...schema, description: 'Copied by a decorator.' };
      },
    });
    const { bundle: res } = await bundle({
      config: await createConfig({
        plugins: [{ id: 'test', decorators: { oas3: { 'copy-schema': copySchema } } }],
        decorators: { 'test/copy-schema': 'on' },
      }),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        components:
          schemas:
            Order:
              $id: https://api.cafe.redocly.com/schemas/order
              type: object
      `),
      dereference: true,
    });

    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          Order:
            type: object
            description: Copied by a decorator.
    `);
  });

  it('should omit the identifiers of schemas when only a removed component needs them', async () => {
    const { bundle: res } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        paths:
          /orders:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Order'
        components:
          schemas:
            Order:
              $id: https://api.cafe.redocly.com/schemas/order
              type: object
            Category:
              $dynamicRef: '#category'
      `),
      dereference: true,
      removeUnusedComponents: true,
    });

    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      paths:
        /orders:
          get:
            responses:
              '200':
                content:
                  application/json:
                    schema:
                      type: object
    `);
  });

  it('should resolve a $ref to an $anchor in a file that other $refs reach in parts', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          components:
            schemas:
              OrderId:
                $ref: cafe.yaml#/Order/properties/id
              Order:
                $ref: cafe.yaml#/Order
        `,
        'openapi.yaml'
      ),
      externalRefResolver: resolverWithFiles({
        'cafe.yaml': outdent`
          Order:
            type: object
            properties:
              id:
                $ref: '#orderId'
            $defs:
              OrderId:
                $anchor: orderId
                type: string
        `,
      }),
    });

    expect(problems).toEqual([]);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          OrderId: &ref_0
            $anchor: orderId
            type: string
          Order:
            type: object
            properties:
              id:
                $ref: '#/components/schemas/OrderId'
            $defs:
              OrderId: *ref_0
    `);
  });

  it('should dereference a file with an $anchor twice with one resolver', async () => {
    const externalRefResolver = resolverWithFiles({
      'cafe.yaml': outdent`
        Order:
          type: object
          properties:
            id:
              $anchor: orderId
              type: string
            previousId:
              $ref: '#orderId'
      `,
    });
    const dereferenceSchema = async ($ref: string) =>
      bundle({
        config: await createConfig({}),
        doc: parseYamlToDocument(outdent`
          openapi: 3.1.0
          components:
            schemas:
              Order:
                $ref: '${$ref}'
        `),
        externalRefResolver,
        dereference: true,
      });

    await dereferenceSchema('cafe.yaml#/Order/properties/id');
    const { problems } = await dereferenceSchema('cafe.yaml#/Order');

    expect(problems).toEqual([]);
  });

  it('should dereference external refs under x-query operation when dereference is enabled', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-x-query.yaml'),
      dereference: true,
    });

    expect(problems).toHaveLength(0);
    const parsed = res.parsed as any;
    expect(
      parsed.paths['/pet']['x-query'].responses['200'].content['application/json'].schema
    ).toEqual({
      type: 'string',
    });
  });

  it('should place referenced schema inline when referenced schema name resolves to original schema name', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/externalref.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should not place referenced schema inline when component in question is not of type "schemas"', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/external-request-body.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should bundle mediaTypes refs correctly (OAS 3.2)', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: "3.2.0"
        paths:
          /test:
            get:
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      $ref: '#/components/mediaTypes/Test'
        components:
          mediaTypes:
            Test:
              schema:
                $ref: '#/components/schemas/User'
              examples:
                example1:
                  value:
                    id: 1
                    name: John
          schemas:
            User:
              type: object
              properties:
                id:
                  type: integer
                name:
                  type: string
        `,
      'test.yaml'
    );

    const { bundle: res, problems } = await bundleDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({}),
      types: Oas3Types,
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.2.0
      paths:
        /test:
          get:
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    $ref: '#/components/mediaTypes/Test'
      components:
        mediaTypes:
          Test:
            schema:
              $ref: '#/components/schemas/User'
            examples:
              example1:
                value:
                  id: 1
                  name: John
        schemas:
          User:
            type: object
            properties:
              id:
                type: integer
              name:
                type: string
    `);
  });

  it('should inline external media type refs (OAS 3.2)', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/external-media-types.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.2.0
      paths:
        /test:
          get:
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        id:
                          type: integer
                    examples:
                      Test:
                        value:
                          id: 1
              '201':
                description: Created
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        id:
                          type: integer
                    examples:
                      Test:
                        value:
                          id: 1
      components: {}
    `);
  });

  it('should accept parameter in: querystring (OAS 3.2)', async () => {
    const document = outdent`
      openapi: 3.2.0
      paths:
        /test:
          get:
            parameters:
              - name: filters
                in: querystring
                content:
                  application/x-www-form-urlencoded:
                    schema:
                      type: object
                      properties:
                        filters:
                          type: string
    `;

    const { problems } = await bundleFromString({
      source: document,
      config: await createConfig({}),
    });

    expect(problems).toHaveLength(0);
  });

  it('should pull hosted schema', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      externalRefResolver: new BaseResolver({
        http: {
          customFetch: fetchMock,
          headers: [],
        },
      }),
      ref: path.join(__dirname, 'fixtures/refs/hosted.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledWith('https://someexternal.schema', {
      headers: {},
    });
    expect(res.parsed).toMatchSnapshot();
  });

  it('should not bundle url refs if used with keepUrlRefs', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      externalRefResolver: new BaseResolver({
        http: {
          customFetch: fetchMock,
          headers: [],
        },
      }),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-url-refs.yaml'),
      keepUrlRefs: true,
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should not read a local file that a remote API description references', async () => {
    const fileUrl = pathToFileURL(
      path.join(__dirname, 'fixtures/overlay/overlays/schemas/Error.yaml')
    ).href;
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      externalRefResolver: new BaseResolver({
        http: { customFetch: () => Promise.reject(new Error('Unexpected request')), headers: [] },
      }),
      doc: parseYamlToDocument(
        outdent`
          openapi: 3.2.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Error:
                $ref: ${fileUrl}
        `,
        'https://example.com/cafe.yaml'
      ),
    });

    expect(problems.map(({ message }) => message)).toEqual([
      `Can't resolve $ref: A remote document can't reference ${fileUrl}, which is a local file.`,
    ]);
    expect((res.parsed as any).components.schemas.Error).toEqual({ $ref: fileUrl });
  });

  it('should not read a local file that a remote API description references by a Windows path', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      externalRefResolver: new BaseResolver({
        http: { customFetch: () => Promise.reject(new Error('Unexpected request')), headers: [] },
      }),
      doc: parseYamlToDocument(
        outdent`
          openapi: 3.2.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Error:
                $ref: C:\\cafe\\schemas\\Error.yaml
        `,
        'https://example.com/cafe.yaml'
      ),
    });

    expect(problems.map(({ message }) => message)).toEqual([
      "Can't resolve $ref: A remote document can't reference c:\\cafe\\schemas\\Error.yaml, which is a local file.",
    ]);
  });

  it('should bundle refs using $anchors', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        components:
          schemas:
            User:
              type: object
              properties:
                profile:
                  $ref: '#user-profile'
            UserProfile:
              $anchor: user-profile
              type: string
      `,
      ''
    );

    const config = await createConfig({});

    const {
      bundle: { parsed },
      problems,
    } = await bundleDocument({
      document: testDocument,
      config: config,
      externalRefResolver: new BaseResolver(),
      types: Oas3Types,
    });

    expect(problems).toHaveLength(0);
    expect(parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          User:
            type: object
            properties:
              profile:
                $ref: '#user-profile'
          UserProfile:
            $anchor: user-profile
            type: string

    `);
  });

  it('should name the component of an $anchor in another file by its pointer', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(outdent`
        openapi: 3.1.0
        components:
          schemas:
            Order:
              $ref: cafe.yaml#/Order
      `),
      externalRefResolver: resolverWithFiles({
        'cafe.yaml': outdent`
          Order:
            type: object
            properties:
              id:
                $anchor: orderId
                type: string
              previousId:
                $ref: '#orderId'
        `,
      }),
    });

    expect(problems).toEqual([]);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      components:
        schemas:
          Order:
            type: object
            properties:
              id: &ref_0
                $anchor: orderId
                type: string
              previousId:
                $ref: '#/components/schemas/id'
          id: *ref_0
    `);
  });

  it('should throw an error when there is no document to bundle', async () => {
    const config = await createConfig({});
    const wrapper = () =>
      bundle({
        config,
      });

    await expect(wrapper()).rejects.toThrow('Document or reference is required.\n');
  });

  it('should bundle with a doc provided', async () => {
    const {
      bundle: { parsed },
      problems,
    } = await bundle({
      config: await loadConfig({ configPath: path.join(__dirname, 'fixtures/redocly.yaml') }),
      doc: testDocument,
    });

    const origCopy = JSON.parse(JSON.stringify(testDocument.parsed));

    expect(problems).toHaveLength(0);
    expect(parsed).toEqual(origCopy);
  });

  it('should bundle schemas with properties named $ref and externalValues correctly', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-special-names-in-props.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should not fail when bundling openapi with nulls', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths: 
          /:
            get: 
              responses: 
                200:
                  content: 
                    application/json: 
                      schema: 
                        type: object
                        properties: 
                      examples: 
                        Foo:           
      `,
      ''
    );

    const config = await createConfig({});

    const {
      bundle: { parsed },
      problems,
    } = await bundleDocument({
      document: testDocument,
      config: config,
      externalRefResolver: new BaseResolver(),
      types: Oas3Types,
    });

    expect(problems).toHaveLength(0);
    expect(parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      paths:
        /:
          get:
            responses:
              '200':
                content:
                  application/json:
                    schema:
                      type: object
                      properties: null
                    examples:
                      Foo: null
      components: {}

    `);
  });

  it('should normalize self-file explicit $ref in oas2', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/self-file-refs/oas2.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should normalize self-file explicit $ref in nested referenced file', async () => {
    const config = await createConfig({});

    const { bundle: res, problems } = await bundle({
      config,
      ref: path.join(__dirname, 'fixtures/self-file-refs/oas3-root.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should resolve discriminator mapping with relative file refs without "./" prefix', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/discriminator-mapping-file-refs/openapi.yaml'),
    });
    expect(problems).toHaveLength(0);
    const discriminated = (res.parsed as any).components.schemas.discriminated;
    expect(discriminated.discriminator.mapping).toEqual({
      a: '#/components/schemas/type-a',
      b: '#/components/schemas/type-b',
    });
  });

  it('should bundle discriminator with defaultMapping and mapping as component names to the same document', async () => {
    const document = outdent`
      openapi: 3.2.0
      components:
        schemas:
          Pet:
            type: object
            discriminator:
              propertyName: kind
              defaultMapping: Cat
              mapping:
                cat: Cat
          Cat:
            type: object
            properties:
              kind:
                type: string

    `;

    const {
      bundle: { parsed },
      problems,
    } = await bundleFromString({
      source: document,
      config: await createConfig({}),
    });

    expect(problems).toMatchInlineSnapshot(`[]`);
    expect(parsed).toMatchInlineSnapshot(document);
  });
});

describe('refTypes of a bundle', () => {
  const files: Record<string, string> = {
    'order.yaml': outdent`
      type: object
      properties:
        id:
          type: string
    `,
    'schemas.yaml': outdent`
      Order:
        $ref: order.yaml
      OrderStatus:
        type: string
      Receipt:
        $ref: empty.yaml
    `,
    'missing-schema.yaml': outdent`
      $ref: schemas.yaml#/Missing
    `,
    'receipt.yaml': outdent`
      type: object
      properties:
        order:
          $ref: invalid.yaml
    `,
    'receipts.yaml': outdent`
      Receipt:
        $ref: receipt.yaml
    `,
    'order-id.yaml': outdent`
      name: orderId
      in: path
      required: true
      schema:
        type: string
    `,
    'empty.yaml': '',
    'invalid.yaml': outdent`
      Order:
        type: object
      OrderSta
    `,
  };

  async function getRefTypeNames(description: string, rawConfig: RawUniversalConfig = {}) {
    const { refTypes } = await bundleDocument({
      document: parseYamlToDocument(description, 'https://example.com/cafe.yaml'),
      externalRefResolver: new BaseResolver({
        http: {
          customFetch: async (url: string) => new Response(files[path.posix.basename(url)]),
          headers: [],
        },
      }),
      config: await createConfig(rawConfig),
      types: Oas3Types,
    });

    return Object.fromEntries(
      Array.from(refTypes ?? []).map(([file, type]) => [path.posix.basename(file), type.name])
    );
  }

  it.each([
    ['a whole file', 'order.yaml', { 'order.yaml': 'Schema' }],
    ['a whole empty file', 'empty.yaml', { 'empty.yaml': 'Schema' }],
    ['a whole file with invalid YAML', 'invalid.yaml', { 'invalid.yaml': 'Schema' }],
    ['a part that is a $ref to a whole file', 'schemas.yaml#/Order', { 'order.yaml': 'Schema' }],
    [
      'a part that is a $ref to a whole empty file',
      'schemas.yaml#/Receipt',
      { 'empty.yaml': 'Schema' },
    ],
    ['a whole file that is a $ref to a missing part', 'missing-schema.yaml', {}],
    ['a part of a file', 'schemas.yaml#/OrderStatus', {}],
    ['a missing part of a file', 'schemas.yaml#/Missing', {}],
    ['a part of a file with invalid YAML', 'invalid.yaml#/Order', {}],
    ['a component of the same file', '#/components/schemas/Page', {}],
  ])('should have only the types of whole files for a $ref to %s', async (_name, ref, expected) => {
    const refTypeNames = await getRefTypeNames(outdent`
      openapi: 3.0.0
      components:
        schemas:
          Page:
            type: object
          Order:
            $ref: '${ref}'
    `);

    expect(refTypeNames).toEqual(expected);
  });

  it('should keep the type of a whole file when another $ref uses a part of the file', async () => {
    const refTypeNames = await getRefTypeNames(outdent`
      openapi: 3.0.0
      components:
        parameters:
          OrderId:
            $ref: order-id.yaml
        schemas:
          OrderId:
            $ref: order-id.yaml#/schema
    `);

    expect(refTypeNames).toEqual({ 'order-id.yaml': 'Parameter' });
  });

  it('should keep the type of a whole file when the pointer of another $ref goes through it to a missing part', async () => {
    const refTypeNames = await getRefTypeNames(outdent`
      openapi: 3.0.0
      components:
        schemas:
          Receipt:
            $ref: receipt.yaml
          Missing:
            $ref: receipts.yaml#/Receipt/properties/order/missing
    `);

    expect(refTypeNames).toEqual({ 'receipt.yaml': 'Schema', 'invalid.yaml': 'Schema' });
  });

  it('should have the type of a whole empty file when a decorator removes the $ref to it', async () => {
    const removeRef: Oas3Decorator = () => ({
      ref(node) {
        // deliberately breaks the node: the type does not allow a reference without a $ref
        delete (node as Partial<OasRef>).$ref;
      },
    });

    const refTypeNames = await getRefTypeNames(
      outdent`
        openapi: 3.0.0
        components:
          schemas:
            Receipt:
              $ref: empty.yaml
      `,
      {
        plugins: [{ id: 'test', decorators: { oas3: { 'remove-ref': removeRef } } }],
        decorators: { 'test/remove-ref': 'on' },
      }
    );

    expect(refTypeNames).toEqual({ 'empty.yaml': 'Schema' });
  });
});

describe('bundleFromString', () => {
  it('should bundle from string using bundleFromString', async () => {
    const {
      bundle: { parsed: _parsed, ...rest },
      problems,
    } = await bundleFromString({
      config: await createConfig(`
        extends:
        - recommended
      `),
      source: testDocument.source.body,
    });
    expect(problems).toHaveLength(0);
    expect(rest.source.body).toEqual(stringDocument);
  });
});

describe('bundle async', () => {
  it('should bundle async of version 2.x', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
        asyncapi: '2.6.0'
        info:
          title: Account Service
          version: 1.0.0
          description: This service is in charge of processing user signups
        channels:
          user/signedup:
            subscribe:
              message:
                $ref: '#/components/messages/UserSignedUp'
        components:
          schemas:
            UserSignedUp:
              type: object
              properties:
                displayName:
                  type: string
                  description: Name of the user
          messages:
            UserSignedUp:
              payload:
                $ref: '#/components/schemas/UserSignedUp'
      `,
      ''
    );

    const config = await createConfig({});

    const {
      bundle: { parsed },
      problems,
    } = await bundleDocument({
      document: testDocument,
      config: config,
      externalRefResolver: new BaseResolver(),
      dereference: true,
      types: AsyncApi2Types,
    });

    expect(problems).toHaveLength(0);
    expect(parsed).toMatchInlineSnapshot(`
      asyncapi: 2.6.0
      info:
        title: Account Service
        version: 1.0.0
        description: This service is in charge of processing user signups
      channels:
        user/signedup:
          subscribe:
            message:
              payload: &ref_1
                type: object
                properties: &ref_0
                  displayName:
                    type: string
                    description: Name of the user
      components:
        schemas:
          UserSignedUp:
            type: object
            properties: *ref_0
        messages:
          UserSignedUp:
            payload: *ref_1

    `);
  });

  it('should bundle async of version 3.0', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
        asyncapi: 3.0.0
        info:
          title: Account Service
          version: 1.0.0
          description: This service is in charge of processing user signups
        operations:
          sendUserSignedup:
            action: send
            messages:
              - $ref: '#/components/messages/UserSignedUp'
        components:
          schemas:
            UserSignedUp:
              type: object
              properties:
                displayName:
                  type: string
                  description: Name of the user
          messages:
            UserSignedUp:
              payload:
                $ref: '#/components/schemas/UserSignedUp'
      `,
      ''
    );

    const config = await createConfig({});

    const {
      bundle: { parsed },
      problems,
    } = await bundleDocument({
      document: testDocument,
      config: config,
      externalRefResolver: new BaseResolver(),
      dereference: true,
      types: AsyncApi3Types,
    });

    expect(problems).toHaveLength(0);
    expect(parsed).toMatchInlineSnapshot(`
      asyncapi: 3.0.0
      info:
        title: Account Service
        version: 1.0.0
        description: This service is in charge of processing user signups
      operations:
        sendUserSignedup:
          action: send
          messages:
            - payload: &ref_1
                type: object
                properties: &ref_0
                  displayName:
                    type: string
                    description: Name of the user
      components:
        schemas:
          UserSignedUp:
            type: object
            properties: *ref_0
        messages:
          UserSignedUp:
            payload: *ref_1

    `);
  });

  it('should bundle async of version 3.1 with a ros2 binding', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
        asyncapi: 3.1.0
        info:
          title: Robot Service
          version: 1.0.0
        servers:
          production:
            host: localhost
            protocol: ros2
            bindings:
              ros2:
                domainId: 42
        operations:
          sendCmdVel:
            action: send
            messages:
              - $ref: '#/components/messages/TwistMsg'
        components:
          schemas:
            Twist:
              type: object
              properties:
                linear:
                  type: number
          messages:
            TwistMsg:
              payload:
                $ref: '#/components/schemas/Twist'
      `,
      ''
    );

    const config = await createConfig({});

    const {
      bundle: { parsed },
      problems,
    } = await bundleDocument({
      document: testDocument,
      config: config,
      externalRefResolver: new BaseResolver(),
      dereference: true,
      types: AsyncApi3Types,
    });

    expect(problems).toHaveLength(0);
    expect(parsed).toMatchSnapshot();
  });

  it('should normalize self-file explicit $ref in asyncapi 2', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/self-file-refs/async2.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should normalize self-file explicit $ref in nested referenced file for async3', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/self-file-refs/async3-root.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should keep operation message refs pointing to channel messages in asyncapi 3', async () => {
    const document = parseYamlToDocument(
      outdent`
        asyncapi: 3.0.0
        info:
          title: Ping service
          version: 1.0.0
        channels:
          ping:
            address: /ping
            messages:
              ping:
                $ref: '#/components/messages/ping'
        operations:
          sendPing:
            action: send
            channel:
              $ref: '#/channels/ping'
            messages:
              - $ref: '#/channels/ping/messages/ping'
        components:
          messages:
            ping:
              payload:
                type: string
      `,
      ''
    );

    const { bundle: res, problems } = await bundleDocument({
      document,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({}),
      types: AsyncApi3Types,
    });

    expect(problems).toHaveLength(0);
    expect((res.parsed as any).operations.sendPing.messages).toEqual([
      { $ref: '#/channels/ping/messages/ping' },
    ]);
  });

  it('should keep operation channel refs pointing to root channels in asyncapi 3', async () => {
    const document = parseYamlToDocument(
      outdent`
        asyncapi: 3.0.0
        info:
          title: Ping service
          version: 1.0.0
        channels:
          ping:
            $ref: '#/components/channels/ping'
        operations:
          sendPing:
            action: send
            channel:
              $ref: '#/channels/ping'
        components:
          channels:
            ping:
              address: /ping
      `,
      ''
    );

    const { bundle: res, problems } = await bundleDocument({
      document,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({}),
      types: AsyncApi3Types,
    });

    expect(problems).toHaveLength(0);
    expect((res.parsed as any).operations.sendPing.channel).toEqual({
      $ref: '#/channels/ping',
    });
  });
});

describe('sibling $ref resolution by spec', () => {
  it('should resolve description and summary refs alongside $ref in Schema - OAS 3', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should resolve description and summary refs alongside $ref in Schema - AsyncAPI 3', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/asyncapi.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should resolve description and summary refs alongside $ref in Schema contexts - Arazzo 1', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/arazzo.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should not resolve non-description/summary sibling ref', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-non-summary-desc-ref.yaml'),
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should prefer description from sibling ref over target schema description', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-with-description-ref.yaml'),
    });

    const field = (res.parsed as any).paths['/test'].get.responses['200'].content[
      'application/json'
    ].schema.properties.field;

    expect(problems).toHaveLength(0);
    expect(field.description).toBe('This is a description resolved from a reference file.\n');
  });

  it('should resolve RequestBody.description as $ref sibling to RequestBody $ref (non-Schema context)', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-request-body.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should keep sibling keywords when an external schema file has a root-level $ref', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-root-ref-siblings.yaml'),
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('should bundle refs inside $ref siblings that collide with resolved schema keys', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-sibling-collision.yaml'),
    });

    expect(problems).toHaveLength(0);
    const schema = (res.parsed as any).paths['/demo'].get.responses['200'].content[
      'application/json'
    ].schema;
    expect(schema).toEqual({
      $ref: '#/components/schemas/Test',
      properties: {
        second: { $ref: '#/components/schemas/BaseProblem' },
      },
    });
    expect((res.parsed as any).components.schemas.BaseProblem).toEqual({
      type: 'object',
      properties: {
        title: { type: 'string' },
      },
    });
  });

  it('should not crash when a $ref with siblings resolves to null', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        info:
          title: Test
          version: 1.0.0
        paths: {}
        components:
          schemas:
            Nullish:
              $ref: '#/components/schemas/Target'
              description: composed over null
            Target: null
      `,
      ''
    );

    const { bundle: res, problems } = await bundleDocument({
      document,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({}),
      types: Oas3Types,
    });

    expect(problems).toHaveLength(0);
    expect((res.parsed as any).components.schemas.Nullish).toEqual({
      $ref: '#/components/schemas/Target',
      description: 'composed over null',
    });
  });

  it('should bundle discriminator mappings that point to composed schemas', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-discriminator-mapping.yaml'),
    });

    expect(problems).toHaveLength(0);
    const schemas = (res.parsed as any).components.schemas;
    expect(schemas.Pet.discriminator.mapping.cat).toEqual('#/components/schemas/Cat');
    expect(schemas.Cat).toEqual({
      title: 'Cat',
      $ref: '#/components/schemas/BaseProblem',
      properties: {
        toy: { $ref: '#/components/schemas/Toy' },
      },
    });
    expect(schemas.Toy).toEqual({ type: 'string' });
  });

  it('should keep referenced composed schemas when removing unused components', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-root-ref-siblings.yaml'),
      removeUnusedComponents: true,
    });

    expect(problems).toHaveLength(0);
    expect(Object.keys((res.parsed as any).components.schemas).sort()).toEqual([
      'BadRequest',
      'BaseProblem',
    ]);
  });

  it('should keep sibling keywords when a referenced component has a root-level $ref', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/sibling-refs/openapi-root-ref-siblings.yaml'),
    });

    expect(problems).toHaveLength(0);
    const schemas = (res.parsed as any).components.schemas;
    expect(schemas.Problem).toEqual({
      $ref: '#/components/schemas/ProblemAlias',
      description: 'Composed problem',
    });
    expect(schemas.ProblemAlias).toEqual({
      $ref: '#/components/schemas/BaseProblem',
      title: 'Problem alias',
    });
    expect(schemas.BaseProblem).toEqual({
      type: 'object',
      properties: {
        title: { type: 'string' },
      },
    });
  });
});

describe('bundle with --component-names-strategy title', () => {
  it('should build Schema component names from title when flag is on', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/title-naming/openapi.yaml'),
      componentNamesStrategy: 'title',
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('reports an error when a schema has no `title`', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/title-naming-missing-title/openapi.yaml'),
      componentNamesStrategy: 'title',
    });
    expect(replaceSourceWithRef(problems, __dirname)).toMatchInlineSnapshot(`
      - ruleId: bundler
        severity: error
        message: Schema must define a \`title\` when using \`--component-names-strategy title\`.
        location:
          - source: fixtures/refs/title-naming-missing-title/schemas/NoTitle.yaml
            pointer: '#/'
            reportOnKey: false
        forceSeverity: error
        suggest: []
    `);
  });

  it('sanitizes unsupported characters in a title into the component name', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/title-naming-unsupported-title/openapi.yaml'),
      componentNamesStrategy: 'title',
    });
    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchSnapshot();
  });

  it('reports a title collision once and points `from` at the first schema, even when referenced repeatedly', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/title-naming-collision/openapi.yaml'),
      componentNamesStrategy: 'title',
    });
    expect(problems).toHaveLength(1);
    expect(replaceSourceWithRef(problems, __dirname)).toMatchInlineSnapshot(`
      - ruleId: bundler
        severity: warn
        message: >-
          Title "User" maps to component name \`User\`, already used by another schema.
          Rename one of the titles.
        location:
          - source: fixtures/refs/title-naming-collision/schemas/b/User.yaml
            pointer: '#/title'
            reportOnKey: false
        from:
          source: fixtures/refs/title-naming-collision/schemas/a/User.yaml
          pointer: '#/title'
        forceSeverity: warn
        suggest: []
    `);
  });

  it('leaves non-schema components (parameters) untouched when the flag is on', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/refs/openapi-with-external-refs-conflicting-names.yaml'),
      componentNamesStrategy: 'title',
    });
    expect(replaceSourceWithRef(problems, __dirname)).toMatchInlineSnapshot(`
      - ruleId: bundler
        severity: warn
        message: >-
          Two schemas are referenced with the same name but different content. Renamed
          param-b to param-b-2.
        location:
          - source: fixtures/refs/openapi-with-external-refs-conflicting-names.yaml
            pointer: '#/paths/~1pet/put/parameters/1'
            reportOnKey: false
        forceSeverity: warn
        suggest: []
    `);
  });
});

describe('bundle with overlays', () => {
  it('should apply overlays before decorators and bundle the files they reference', async () => {
    const overlayPath = path.join(__dirname, 'fixtures/overlay/overlays/public.yaml');
    const {
      bundle: res,
      problems,
      fileDependencies,
    } = await bundle({
      config: await createConfig({ decorators: { 'remove-x-internal': 'on' } }),
      ref: path.join(__dirname, 'fixtures/overlay/openapi.yaml'),
      overlays: [overlayPath],
      removeUnusedComponents: true,
    });

    expect(problems).toHaveLength(0);
    expect(fileDependencies).toContain(overlayPath);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.1.0
      info:
        title: Museum API
        version: 1.0.0
      paths:
        /tickets:
          get:
            summary: List tickets
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    schema:
                      $ref: '#/components/schemas/Ticket'
      components:
        schemas:
          Ticket:
            type: object
            properties:
              id:
                type: string

    `);
  });

  it('should bundle the files a local overlay references when the API description is remote', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      externalRefResolver: new BaseResolver({
        http: { customFetch: () => Promise.reject(new Error('Unexpected request')), headers: [] },
      }),
      doc: parseYamlToDocument(
        outdent`
          openapi: 3.2.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths:
            /menu/{menuItemId}:
              delete:
                summary: Delete a menu item
                operationId: deleteMenuItem
                responses:
                  '204':
                    description: Menu item deleted successfully.
        `,
        'https://example.com/cafe.yaml'
      ),
      overlays: [path.join(__dirname, 'fixtures/overlay/overlays/not-found.yaml')],
      // The overlay's local files are bundled even though URL references are kept.
      keepUrlRefs: true,
    });

    expect(problems).toHaveLength(0);
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu/{menuItemId}:
          delete:
            summary: Delete a menu item
            operationId: deleteMenuItem
            responses:
              '204':
                description: Menu item deleted successfully.
              '404':
                $ref: '#/components/responses/NotFound'
      components:
        schemas:
          Error:
            type: object
            properties:
              title:
                type: string
                description: Short summary of the problem type.
              status:
                type: integer
                format: int32
            required:
              - title
              - status
        responses:
          NotFound:
            description: Resource not found.
            content:
              application/problem+json:
                schema:
                  $ref: '#/components/schemas/Error'
    `);
  });

  it('should dereference after applying overlays', async () => {
    const { bundle: res, problems } = await bundle({
      config: await createConfig({}),
      ref: path.join(__dirname, 'fixtures/overlay/recursive.yaml'),
      overlays: [path.join(__dirname, 'fixtures/overlay/recursive-overlay.yaml')],
      dereference: true,
    });

    expect(problems).toHaveLength(0);
    const schema = (res.parsed as any).paths['/nodes'].get.responses['200'].content[
      'application/json'
    ].schema;
    expect(schema.description).toBe('A tree node');
    expect(schema.properties.children.items.description).toBe('A tree node');
    expect(schema.properties.children.description).toBe('Child nodes');
  });

  it('should report an unresolved ref once when dereferencing after overlays', async () => {
    const { problems } = await bundle({
      config: await createConfig({}),
      doc: parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Museum API
            version: 1.0.0
          components:
            schemas:
              Ticket:
                $ref: ./missing.yaml
        `,
        path.join(__dirname, 'fixtures/overlay/openapi.yaml')
      ),
      overlays: [path.join(__dirname, 'fixtures/overlay/overlays/public.yaml')],
      dereference: true,
    });

    expect(problems.map(({ message }) => message.split(':')[0])).toEqual(["Can't resolve $ref"]);
  });

  it('should reject an overlay that is not an Overlay document', async () => {
    const apiPath = path.join(__dirname, 'fixtures/overlay/openapi.yaml');

    await expect(
      bundle({ config: await createConfig({}), ref: apiPath, overlays: [apiPath] })
    ).rejects.toThrow(`${apiPath} is not an Overlay 1.0, 1.1, or 1.2 document.`);
  });
});
