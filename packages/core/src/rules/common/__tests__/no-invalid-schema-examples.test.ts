import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('no-invalid-schema-examples', () => {
  it('should report on invalid falsy example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        components:
          schemas:
            Car:
              type: object
              properties:
                color:
                  type: string
                  example: 0
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-schema-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/components/schemas/Car/properties/color",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/schemas/Car/properties/color/example",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-schema-examples",
          "ruleId": "no-invalid-schema-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a decimal example that is a multiple of a decimal multipleOf', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.3
        components:
          schemas:
            Queue:
              type: object
              properties:
                percent:
                  type: number
                  multipleOf: 0.1
                  example: 98.8
                price:
                  type: number
                  multipleOf: 0.01
                  example: 4.35
                wrong:
                  type: number
                  multipleOf: 0.1
                  example: 98.85
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-schema-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/components/schemas/Queue/properties/wrong",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/schemas/Queue/properties/wrong/example",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: must be multiple of 0.1.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-schema-examples",
          "ruleId": "no-invalid-schema-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on readOnly/writeOnly properties in schema example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        components:
          schemas:
            Car:
              type: object
              properties:
                readOnlyProp:
                  type: string
                  readOnly: true
                writeOnlyProp:
                  type: string
                  writeOnly: true
              examples:
                valid:
                  value:
                    readOnlyProp: "propValue"
                    writeOnlyProp: "propValue"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-schema-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report on nullable example for OAS3', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.3
        info: {}
        paths:
          /subscriptions:
            get:
              responses:
                "200":
                  content:
                    application/json:
                      schema:
                        nullable: true
                        type: object
                        example: null
                        allOf:
                          - $ref: "#/components/schemas/RiskMetadata"
        components:
          schemas:
            RiskMetadata:
              type: object
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-schema-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report on invalid examples with additional properties', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        components:
          schemas:
            Car:
              type: object
              properties:
                color:
                  type: string
              examples:
                - color: "blue"
                  extraProperty: "not allowed"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-schema-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/components/schemas/Car",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/schemas/Car/examples/0/extraProperty",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: must NOT have unevaluated properties \`extraProperty\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-schema-examples",
          "ruleId": "no-invalid-schema-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not crash when examples in not an array', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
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
                          foo:
                            type: string
                            examples: Wrong multiple example
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-invalid-schema-examples': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report a property that an explicit unevaluatedProperties false forbids', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        components:
          schemas:
            Customer:
              properties:
                name: {}
                email: {}
            NameOnly:
              unevaluatedProperties: false
              properties:
                name: {}
            AllOf:
              allOf:
                - $ref: '#/components/schemas/Customer'
                - $ref: '#/components/schemas/NameOnly'
              example:
                email: ada@cafe.redocly.com
            DependentSchemas:
              properties:
                email: {}
              dependentSchemas:
                email:
                  $ref: '#/components/schemas/NameOnly'
              example:
                email: ada@cafe.redocly.com
            PatternProperties:
              properties:
                customer:
                  $ref: '#/components/schemas/Customer'
              patternProperties:
                ^customer:
                  $ref: '#/components/schemas/NameOnly'
              example:
                customer:
                  email: ada@cafe.redocly.com
            AdditionalProperties:
              allOf:
                - properties:
                    customer:
                      $ref: '#/components/schemas/Customer'
                - additionalProperties:
                    $ref: '#/components/schemas/NameOnly'
              example:
                customer:
                  email: ada@cafe.redocly.com
            PrefixItems:
              allOf:
                - items:
                    $ref: '#/components/schemas/Customer'
                - prefixItems:
                    - $ref: '#/components/schemas/NameOnly'
              example:
                - email: ada@cafe.redocly.com
      `,
      'foobar.yaml'
    );

    for (const allowAdditionalProperties of [false, true]) {
      const results = await lintDocument({
        externalRefResolver: new BaseResolver(),
        document,
        config: await createConfig({
          rules: { 'no-invalid-schema-examples': { severity: 'error', allowAdditionalProperties } },
        }),
      });

      expect(
        replaceSourceWithRef(results).map((problem) => [
          problem.message,
          problem.location[0].pointer,
        ])
      ).toMatchInlineSnapshot(`
        [
          [
            "Example value must conform to the schema: must NOT have unevaluated properties \`email\`.",
            "#/components/schemas/AllOf/example/email",
          ],
          [
            "Example value must conform to the schema: must NOT have unevaluated properties \`email\`.",
            "#/components/schemas/DependentSchemas/example/email",
          ],
          [
            "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
            "#/components/schemas/PatternProperties/example/customer/email",
          ],
          [
            "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
            "#/components/schemas/AdditionalProperties/example/customer/email",
          ],
          [
            "Example value must conform to the schema: \`0\` property must NOT have unevaluated properties \`email\`.",
            "#/components/schemas/PrefixItems/example/0/email",
          ],
        ]
      `);
    }
  });

  it('should report a property that no allOf branch declares for the same value', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        components:
          schemas:
            Name:
              properties:
                name: {}
            Email:
              properties:
                email: {}
            ItemsNextToProperties:
              items:
                $ref: '#/components/schemas/Email'
              properties:
                customer:
                  $ref: '#/components/schemas/Name'
              example:
                customer:
                  email: ada@cafe.redocly.com
            ItemsAfterPrefixItems:
              prefixItems:
                - $ref: '#/components/schemas/Name'
              items:
                $ref: '#/components/schemas/Email'
              example:
                - email: ada@cafe.redocly.com
            EmptyPropertyName:
              properties:
                email: {}
                '':
                  $ref: '#/components/schemas/Name'
              example:
                '':
                  email: ada@cafe.redocly.com
            EncodedPropertyName:
              properties:
                50 off:
                  $ref: '#/components/schemas/Email'
                50%20off:
                  $ref: '#/components/schemas/Name'
              example:
                50%20off:
                  email: ada@cafe.redocly.com
            CircularAllOf:
              allOf:
                - $ref: '#/components/schemas/CircularAllOf'
              properties:
                customer:
                  $ref: '#/components/schemas/Name'
              example:
                customer:
                  email: ada@cafe.redocly.com
            Pickup:
              required:
                - type
              properties:
                type:
                  const: pickup
                customer:
                  properties:
                    name: {}
            OneOf:
              properties:
                note: {}
              oneOf:
                - $ref: '#/components/schemas/Pickup'
              example:
                type: pickup
                note: No sugar
            Discriminator:
              properties:
                note: {}
                customer:
                  additionalProperties: true
              discriminator:
                propertyName: type
              oneOf:
                - $ref: '#/components/schemas/Pickup'
              example:
                type: pickup
                note: No sugar
                customer:
                  email: ada@cafe.redocly.com
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-schema-examples': 'error' } }),
    });

    expect(
      replaceSourceWithRef(results).map((problem) => [problem.message, problem.location[0].pointer])
    ).toMatchInlineSnapshot(`
      [
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/ItemsNextToProperties/example/customer/email",
        ],
        [
          "Example value must conform to the schema: \`0\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/ItemsAfterPrefixItems/example/0/email",
        ],
        [
          "Example value must conform to the schema: must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/EmptyPropertyName/example//email",
        ],
        [
          "Example value must conform to the schema: \`50%20off\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/EncodedPropertyName/example/50%20off/email",
        ],
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/CircularAllOf/example/customer/email",
        ],
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/CircularAllOf/example/customer/email",
        ],
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/CircularAllOf/example/customer/email",
        ],
        [
          "Example value must conform to the schema: must NOT have unevaluated properties \`note\`.",
          "#/components/schemas/OneOf/example/note",
        ],
        [
          "Example value must conform to the schema: must match exactly one schema in oneOf.",
          "#/components/schemas/OneOf/example",
        ],
        [
          "Example value must conform to the schema: must NOT have unevaluated properties \`type\`.",
          "#/components/schemas/OneOf/example/type",
        ],
        [
          "Example value must conform to the schema: must NOT have unevaluated properties \`type\`.",
          "#/components/schemas/Discriminator/example/type",
        ],
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`email\`.",
          "#/components/schemas/Discriminator/example/customer/email",
        ],
        [
          "Example value must conform to the schema: must NOT have unevaluated properties \`note\`.",
          "#/components/schemas/Discriminator/example/note",
        ],
      ]
    `);
  });
});
