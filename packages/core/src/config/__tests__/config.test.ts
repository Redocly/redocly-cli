import { type SpecVersion } from '../../oas-types.js';
import { Config } from '../config.js';
import { createConfig } from '../index.js';

// Create the config and clean up not needed props for consistency
const testConfig: Config = await createConfig(
  {
    apis: {
      'test@v1': {
        root: 'resources/pets.yaml',
        rules: { 'operation-summary': 'warn' },
      },
    },
    telemetry: 'on',
    rules: { 'operation-summary': 'error', 'no-empty-servers': 'error' },
    resolve: { http: { headers: [] } },
  },
  {
    configPath: 'redocly.yaml',
  }
);
testConfig.plugins = [];

describe('Config.forAlias', () => {
  it('should get config instance for an alias defined in the "apis" section', () => {
    const aliasConfig = testConfig.forAlias('test@v1');
    expect(aliasConfig).toMatchInlineSnapshot(`
      Config {
        "_alias": "test@v1",
        "_usedRules": Set {},
        "_usedVersions": Set {},
        "configPath": "redocly.yaml",
        "decorators": {
          "arazzo1": {},
          "arazzo1_1": {},
          "async2": {},
          "async3": {},
          "graphql": {},
          "oas2": {},
          "oas3_0": {},
          "oas3_1": {},
          "oas3_2": {},
          "openrpc1": {},
          "overlay1": {},
        },
        "diff": {
          "async3": {},
          "oas3_0": {},
          "oas3_1": {},
          "oas3_2": {},
        },
        "doNotResolveExamples": false,
        "document": {
          "parsed": {
            "apis": {
              "test@v1": {
                "root": "resources/pets.yaml",
                "rules": {
                  "operation-summary": "warn",
                },
              },
            },
            "resolve": {
              "http": {
                "headers": [],
              },
            },
            "rules": {
              "no-empty-servers": "error",
              "operation-summary": "error",
            },
            "telemetry": "on",
          },
          "source": Source {
            "absoluteRef": "redocly.yaml",
            "body": "",
            "mimeType": undefined,
          },
        },
        "ignore": {},
        "plugins": [],
        "preprocessors": {
          "arazzo1": {},
          "arazzo1_1": {},
          "async2": {},
          "async3": {},
          "graphql": {},
          "oas2": {},
          "oas3_0": {},
          "oas3_1": {},
          "oas3_2": {},
          "openrpc1": {},
          "overlay1": {},
        },
        "recheck": {
          "rules": {},
        },
        "resolve": {
          "http": {
            "customFetch": undefined,
            "headers": [],
          },
        },
        "resolvedConfig": {
          "arazzo1Decorators": {},
          "arazzo1Preprocessors": {},
          "arazzo1Rules": {},
          "arazzo1_1Decorators": {},
          "arazzo1_1Preprocessors": {},
          "arazzo1_1Rules": {},
          "async2Decorators": {},
          "async2Preprocessors": {},
          "async2Rules": {},
          "async3Decorators": {},
          "async3Diff": {},
          "async3Preprocessors": {},
          "async3Rules": {},
          "decorators": {},
          "diff": {},
          "graphqlRules": {},
          "oas2Decorators": {},
          "oas2Preprocessors": {},
          "oas2Rules": {},
          "oas3_0Decorators": {},
          "oas3_0Diff": {},
          "oas3_0Preprocessors": {},
          "oas3_0Rules": {},
          "oas3_1Decorators": {},
          "oas3_1Diff": {},
          "oas3_1Preprocessors": {},
          "oas3_1Rules": {},
          "oas3_2Decorators": {},
          "oas3_2Diff": {},
          "oas3_2Preprocessors": {},
          "oas3_2Rules": {},
          "openrpc1Decorators": {},
          "openrpc1Preprocessors": {},
          "openrpc1Rules": {},
          "overlay1Decorators": {},
          "overlay1Preprocessors": {},
          "overlay1Rules": {},
          "plugins": undefined,
          "preprocessors": {},
          "recheck": {
            "rules": {},
          },
          "resolve": {
            "http": {
              "headers": [],
            },
          },
          "rules": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "telemetry": "on",
        },
        "resolvedRefMap": Map {},
        "rules": {
          "arazzo1": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "arazzo1_1": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "async2": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "async3": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "graphql": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "oas2": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "oas3_0": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "oas3_1": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "oas3_2": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "openrpc1": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
          "overlay1": {
            "no-empty-servers": "error",
            "operation-summary": "warn",
          },
        },
      }
    `);
  });
  it('should take into account a config file', () => {
    const aliasConfig = testConfig.forAlias('test@v1');
    expect(aliasConfig.configPath).toEqual('redocly.yaml');
  });
  it('should return the same config when there is no alias provided', () => {
    expect(testConfig.forAlias()).toEqual(testConfig);
  });
  it('should handle wrong alias - return the same governance config, empty features', () => {
    expect(testConfig.forAlias('wrong-alias')).toEqual(testConfig);
  });
  it('should merge apis.<name>.client over the root client block key by key', async () => {
    const config = await createConfig({
      client: {
        outputMode: 'split',
        generators: ['typescript', 'zod'],
        pagination: {
          style: 'cursor',
          cursorParam: 'cursor',
          nextCursor: '/next_cursor',
          items: '/items',
        },
      },
      apis: {
        orders: {
          root: './orders.yaml',
          clientOutput: './generated/orders/client.ts',
          client: {
            telemetry: 'on',
            pagination: {
              items: '/orders',
            },
          },
        },
        users: {
          root: './users.yaml',
          clientOutput: './generated/users/client.ts',
        },
      },
    });

    expect(config.forAlias('orders').resolvedConfig.client).toEqual({
      outputMode: 'split',
      generators: ['typescript', 'zod'],
      telemetry: 'on',
      pagination: {
        style: 'cursor',
        cursorParam: 'cursor',
        nextCursor: '/next_cursor',
        items: '/orders',
      },
    });
    expect(config.forAlias('users').resolvedConfig.client).toEqual({
      outputMode: 'split',
      generators: ['typescript', 'zod'],
      pagination: {
        style: 'cursor',
        cursorParam: 'cursor',
        nextCursor: '/next_cursor',
        items: '/items',
      },
    });
  });
});

describe('Config.extendTypes', () => {
  let oas3 = vi.fn();
  let oas2 = vi.fn();
  let plugins = [
    {
      id: 'test-types-plugin',
      typeExtension: {
        oas3,
        oas2,
      },
    },
  ];

  it('should call only oas3 types extension', () => {
    const config = new Config({}, { plugins });
    config.extendTypes({}, 'oas3_0');
    expect(oas3).toHaveBeenCalledTimes(1);
    expect(oas2).toHaveBeenCalledTimes(0);
  });
  it('should call only oas2 types extension', () => {
    const config = new Config({}, { plugins });
    config.extendTypes({}, 'oas2');
    expect(oas3).toHaveBeenCalledTimes(0);
    expect(oas2).toHaveBeenCalledTimes(1);
  });
  it('should throw error if for oas version different from 2 and 3', () => {
    const config = new Config({}, { plugins });
    expect(() => config.extendTypes({}, 'something else' as SpecVersion)).toThrow(
      'Not implemented'
    );
  });
});

describe('generation ignore object', () => {
  it('should generate config with absoluteUri for ignore', () => {
    const ignore = {
      'some-path/openapi.yaml': {
        'no-unused-components': new Set(['#/components/schemas/Foo']),
      },
      'https://some-path.yaml': {
        'no-unused-components': new Set(['#/components/schemas/Foo']),
      },
    };

    const config = new Config(testConfig.resolvedConfig, { ignore });
    config.resolvedConfig = 'resolvedConfig stub' as any;

    expect(config).toMatchSnapshot();
  });
});
