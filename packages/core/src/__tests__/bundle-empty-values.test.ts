import { outdent } from 'outdent';

import { bundleFromString } from '../bundle/bundle.js';
import { createConfig } from '../config/index.js';

describe('bundle with empty values', () => {
  it.each([
    ['3.1.0 discriminator', 'openapi: 3.1.0', 'schemas:\n    Dish:\n      discriminator:'],
    [
      '3.1.0 mapping',
      'openapi: 3.1.0',
      'schemas:\n    Dish:\n      discriminator:\n        mapping:',
    ],
    ['3.1.0 schema', 'openapi: 3.1.0', 'schemas:\n    Dish:'],
  ])('should bundle an empty %s', async (_name, version, components) => {
    const { bundle } = await bundleFromString({
      source: `${version}\ncomponents:\n  ${components}\n`,
      config: await createConfig({}),
      removeUnusedComponents: true,
    });

    expect(bundle).toBeDefined();
  });

  it.each(['openapi: 3.1.0', "swagger: '2.0'"])(
    'should bundle an empty security requirement (%s)',
    async (version) => {
      const { bundle } = await bundleFromString({
        source: outdent`
          ${version}
          security:
            -
        `,
        config: await createConfig({}),
        removeUnusedComponents: true,
      });

      expect(bundle.parsed).toMatchObject({ security: [null] });
    }
  );

  it('should bundle an empty Swagger definition', async () => {
    const { bundle } = await bundleFromString({
      source: "swagger: '2.0'\ndefinitions:\n  Dish:\n",
      config: await createConfig({}),
      removeUnusedComponents: true,
    });

    expect(bundle).toBeDefined();
  });

  it.each([
    ['list', '[ext/dish.yaml]'],
    ['string', 'ext/dish.yaml'],
  ])(
    'should report an unresolved $ref for a discriminator mapping that is a %s',
    async (_name, mapping) => {
      const { problems } = await bundleFromString({
        source: outdent`
        openapi: 3.1.0
        components:
          schemas:
            Dish:
              discriminator:
                propertyName: type
                mapping: ${mapping}
      `,
        config: await createConfig({}),
        removeUnusedComponents: true,
      });

      expect(problems.map((problem) => problem.message)).toContain("Can't resolve $ref");
    }
  );
});
