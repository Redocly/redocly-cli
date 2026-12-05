import { outdent } from 'outdent';

import { parseYamlToDocument, yamlSerializer } from '../../../../../__tests__/utils.js';
import { bundleDocument } from '../../../../bundle/bundle-document.js';
import { createConfig } from '../../../../config/index.js';
import { Oas2Types, Oas3Types, Oas3_2Types } from '../../../../index.js';
import { BaseResolver } from '../../../../resolve.js';

describe('oas3 filter-out', () => {
  expect.addSnapshotSerializer(yamlSerializer);

  const inputDoc = parseYamlToDocument(
    outdent`
        openapi: 3.0.0
        paths:
          /pet:
            x-audience: Private
            post:
              summary: test
          /user:
            x-audience: Protected
            post:
              summary: test          
          /order:
            x-audience: [Private, Protected]
            post:
              operationId: storeOrder
              parameters:
                - name: api_key
              callbacks:
                x-access: protected
                orderInProgress:
                  x-internal: true`
  );

  it('should remove /pet path and y parameter', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        /pet:
          x-access: private
          get:
            parameters:
              - $ref: '#/components/parameters/y'
      components:
        parameters:
          x:
            name: x
          y:
            x-access: private
            name: y  
    `
    );
    const { bundle: res } = await bundleDocument({
      document: testDocument,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: { 'filter-out': { property: 'x-access', value: 'private' } },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
          openapi: 3.0.0
          components:
            parameters:
              x:
                name: x

                `);
  });

  it('should remove only /order path', async () => {
    const { bundle: res } = await bundleDocument({
      document: inputDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Private', 'Protected'],
            matchStrategy: 'all',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /pet:
          x-audience: Private
          post:
            summary: test
        /user:
          x-audience: Protected
          post:
            summary: test
      components: {}
      
      `);
  });

  it('should remove all paths', async () => {
    const { bundle: res } = await bundleDocument({
      document: inputDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Private', 'Protected'],
            matchStrategy: 'any',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
        openapi: 3.0.0
        components: {}
        
        `);
  });

  it('should remove requestBody', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        /pet:
          post:
            summary: test
            requestBody:
              content:
                x-access: private
                application/x-www-form-urlencoded:
                  schema:
                    type: object
      components: {}
            
        `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-access',
            value: 'private',
            matchStrategy: 'any',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /pet:
          post:
            summary: test
      components: {}

    `);
  });

  it('should remove /pet path and /my/path/false path', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        /pet:
          get:
            x-prop: false
            parameters:
              - $ref: '#/components/parameters/x'
        /my/path/false:
          x-access: private
          x-prop: false
          get:
            parameters:
              - $ref: '#/components/parameters/x'
        /my/path/null:
          x-access: private
          x-prop: null
          get:
            parameters:
              - $ref: '#/components/parameters/x'
      components:
        parameters:
          x:
            name: x
            
            `
    );
    const { bundle: res } = await bundleDocument({
      document: testDocument,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: { 'filter-out': { property: 'x-prop', value: false } },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /my/path/null:
          x-access: private
          x-prop: null
          get:
            parameters:
              - $ref: '#/components/parameters/x'
      components:
        parameters:
          x:
            name: x

            `);
  });

  it('should remove /my/path/null path ', async () => {
    const testDocument = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        /pet:
          x-access: private
          get:
            x-prop: false
            parameters:
              - $ref: '#/components/parameters/y'
        /my/path/false:
          x-access: private
          x-prop: false
          get:
            parameters:
              - $ref: '#/components/parameters/y'
        /my/path/null:
          x-access: private
          x-prop: null
          get:
            parameters:
              - $ref: '#/components/parameters/y'
      components:
        parameters:
          x:
            name: x
            
            `
    );
    const { bundle: res } = await bundleDocument({
      document: testDocument,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: { 'filter-out': { property: 'x-prop', value: null } },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /pet:
          x-access: private
          get:
            x-prop: false
            parameters:
              - $ref: '#/components/parameters/y'
        /my/path/false:
          x-access: private
          x-prop: false
          get:
            parameters:
              - $ref: '#/components/parameters/y'
      components:
        parameters:
          x:
            name: x

            `);
  });
});

describe('oas2 filter-out', () => {
  it('should clean all parameters and responses ', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        swagger: '2.0'
        host: api.instagram.com
        paths:
          '/geographies/{geo-id}/media/recent':
            get:
              parameters:
                - description: The geography ID.
                  x-access: private
                  in: path
                  name: geo-id
                  required: true
                  type: string
                - description: Max number of media to return.
                  x-access: protected
                  format: int32
                  in: query
                  name: count
                  required: false
                  type: integer
              responses:
                $ref: '#/components/response/200'
        components:
          response:
            '200':
                  description: List of recent media entries.
                  x-access: [protected, public]            
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-access',
            value: ['private', 'protected'],
            matchStrategy: 'any',
          },
        },
      }),
      types: Oas2Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      swagger: '2.0'
      host: api.instagram.com
      paths:
        /geographies/{geo-id}/media/recent:
          get: {}
      components:
        response:
          '200':
            description: List of recent media entries.
            x-access:
              - protected
              - public

    `);
  });
});

describe('oas3 filter-out with applyTo: Operation', () => {
  expect.addSnapshotSerializer(yamlSerializer);

  it('should remove only operations with a matching property value', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /users:
            get:
              x-audience: Public
              summary: List users
            post:
              x-audience: Internal
              summary: Create user
          /admin:
            get:
              x-audience: Internal
              summary: Admin panel
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Internal'],
            applyTo: 'Operation',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /users:
          get:
            x-audience: Public
            summary: List users
      components: {}

    `);
  });

  it('should keep operations without the property', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /users:
            get:
              x-audience: Public
              summary: List users
            post:
              summary: Create user (no audience)
          /admin:
            get:
              x-audience: Internal
              summary: Admin panel
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Internal'],
            applyTo: 'Operation',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /users:
          get:
            x-audience: Public
            summary: List users
          post:
            summary: Create user (no audience)
      components: {}

    `);
  });

  it('should remove only operations with specified operationIds', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /foo:
            get:
              operationId: getFoo
            post:
              operationId: createFoo
          /bar:
            get:
              operationId: getBar
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'operationId',
            value: ['getFoo', 'getBar'],
            applyTo: 'Operation',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /foo:
          post:
            operationId: createFoo
      components: {}

    `);
  });

  it('should support matchStrategy: all with applyTo: Operation', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /foo:
            get:
              tags:
                - internal
                - deprecated
            post:
              tags:
                - internal
          /bar:
            get:
              tags:
                - public
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'tags',
            value: ['internal', 'deprecated'],
            applyTo: 'Operation',
            matchStrategy: 'all',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /foo:
          post:
            tags:
              - internal
        /bar:
          get:
            tags:
              - public
      components: {}

    `);
  });

  it('should remove matching operations from additionalOperations', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        paths:
          /users:
            get:
              x-audience: Public
              summary: List users
            additionalOperations:
              COPY:
                x-audience: Internal
                summary: Copy users
              LINK:
                x-audience: Public
                summary: Link users
          /admin:
            additionalOperations:
              PURGE:
                x-audience: Internal
                summary: Purge admin data
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Internal'],
            applyTo: 'Operation',
          },
        },
      }),
      types: Oas3_2Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.2.0
      paths:
        /users:
          get:
            x-audience: Public
            summary: List users
          additionalOperations:
            LINK:
              x-audience: Public
              summary: Link users
      components: {}

    `);
  });
});

describe('oas3 filter-out with applyTo: PathItem', () => {
  expect.addSnapshotSerializer(yamlSerializer);

  it('should remove only path items with a matching property value but should not remove nodes with the property on operation level', async () => {
    const testDoc = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /users:
            x-audience: Public
            get:
              summary: List users
          /admin:
            x-audience: Internal
            get:
              summary: Admin panel
          /health:
            x-audience: Public
            get:
              summary: Health check
              x-audience: Internal
      `
    );
    const { bundle: res } = await bundleDocument({
      document: testDoc,
      externalRefResolver: new BaseResolver(),
      config: await createConfig({
        decorators: {
          'filter-out': {
            property: 'x-audience',
            value: ['Internal'],
            applyTo: 'PathItem',
          },
        },
      }),
      types: Oas3Types,
    });
    expect(res.parsed).toMatchInlineSnapshot(`
      openapi: 3.0.0
      paths:
        /users:
          x-audience: Public
          get:
            summary: List users
        /health:
          x-audience: Public
          get:
            summary: Health check
            x-audience: Internal
      components: {}
    `);
  });
});
