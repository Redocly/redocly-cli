import {
  ResolveError,
  YamlParseError,
  HandledError,
  type Config,
  type RawUniversalApiConfig,
  type ResolvedApiConfig,
  type ResolveConfig,
} from '@redocly/openapi-core';
import * as openapiCore from '@redocly/openapi-core';
import { blue, red, yellow } from 'colorette';
import * as glob from 'glob';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as process from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  getFallbackApisOrExit,
  pathToFilename,
  langToExt,
  checkIfRulesetExist,
  handleError,
  CircularJSONNotSupportedError,
  sortTopLevelKeys,
  cleanColors,
  getAndValidateFileExtension,
  writeToFileByExtension,
} from '../utils/miscellaneous.js';
import { sanitizeLocale, sanitizePath, getPackageRunner } from '../utils/platform.js';
import { cleanArgs } from '../utils/telemetry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

vi.mock('node:os');
vi.mock('colorette');
vi.mock('node:fs');
vi.mock('node:process', async () => {
  const actual = await vi.importActual('node:process');
  return { ...actual };
});
vi.mock('node:path', async () => {
  const actual = await vi.importActual('node:path');
  return { ...actual };
});
vi.mock('glob', async () => {
  const actual = await vi.importActual('glob');
  return { ...actual };
});
vi.mock('@redocly/openapi-core', async () => {
  const actual = await vi.importActual('@redocly/openapi-core');
  return {
    ...actual,
    stringifyYaml: vi.fn((data, _opts) => data as string),
  };
});
describe('pathToFilename', () => {
  it('should use correct path separator', () => {
    const processedPath = pathToFilename('/user/createWithList', '_');
    expect(processedPath).toEqual('user_createWithList');
  });
});

describe('getFallbackApisOrExit', () => {
  const redColoretteMocks = vi.mocked(red);
  const yellowColoretteMocks = vi.mocked(yellow);

  const apis: Record<string, RawUniversalApiConfig> = {
    main: {
      root: 'someFile.yaml',
    },
  };

  let config: Config;

  beforeAll(async () => {
    config = await openapiCore.createConfig({ apis });
  });

  beforeEach(() => {
    yellowColoretteMocks.mockImplementation((text) => text as string);
    redColoretteMocks.mockImplementation((text) => text as string);
    vi.spyOn(process, 'exit').mockImplementation((code) => code as never);
  });

  it('should exit with error because no path provided', async () => {
    const apisConfig = await openapiCore.createConfig({
      apis: {},
    });
    await expect(getFallbackApisOrExit([''], apisConfig)).rejects.toThrow('Path cannot be empty.');
  });

  it('should exit with error when no APIs are provided and config has no apis', async () => {
    const apisConfig = await openapiCore.createConfig({ apis: {} });
    await expect(getFallbackApisOrExit([], apisConfig)).rejects.toThrow(
      'No APIs were provided. Specify an API via the command argument or define one in your config.'
    );
  });

  it('should error if file from config do not exist', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => false);
    await expect(getFallbackApisOrExit(undefined, config)).rejects.toThrow(
      'someFile.yaml does not exist or is invalid.\nPlease provide a valid path.'
    );
  });

  it('should return valid array with results if such file exist', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => true);
    vi.spyOn(path, 'resolve').mockImplementationOnce((_, path) => path);

    const result = await getFallbackApisOrExit(undefined, config);
    expect(process.stderr.write).toHaveBeenCalledTimes(0);
    expect(process.exit).toHaveBeenCalledTimes(0);
    expect(result).toStrictEqual([
      {
        alias: 'main',
        path: 'someFile.yaml',
        output: undefined,
      },
    ]);
  });

  it('should exit with error in case if invalid path provided as args', async () => {
    const apisConfig = await openapiCore.createConfig({
      apis: {},
    });
    vi.mocked(fs.existsSync).mockImplementationOnce(() => false);
    await expect(getFallbackApisOrExit(['someFile.yaml'], apisConfig)).rejects.toThrow(
      'someFile.yaml does not exist or is invalid.\nPlease provide a valid path.'
    );
  });

  it('should exit with error in case if invalid 2 path provided as args', async () => {
    const apisConfig = await openapiCore.createConfig({
      apis: {},
    });
    vi.mocked(fs.existsSync).mockImplementationOnce(() => false);
    await expect(
      getFallbackApisOrExit(['someFile.yaml', 'someFile2.yaml'], apisConfig)
    ).rejects.toThrow(
      'someFile.yaml does not exist or is invalid.\nsomeFile2.yaml does not exist or is invalid.\nPlease provide a valid path.'
    );
  });

  it('should exit with error if only one file exist ', async () => {
    const apisStub = {
      ...apis,
      notExist: {
        root: 'notExist.yaml',
      },
    };
    const configStub = await openapiCore.createConfig({ apis: apisStub });

    vi.mocked(fs.existsSync).mockImplementation((path) =>
      (path as string).endsWith('someFile.yaml')
    );

    await expect(getFallbackApisOrExit(undefined, configStub)).rejects.toThrow(
      'notExist.yaml does not exist or is invalid.\nPlease provide a valid path.'
    );
  });

  it('should work ok if it is url passed', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => false);

    const apisConfig = await openapiCore.createConfig({
      apis: {
        main: {
          root: 'https://someLinkt/petstore.yaml?main',
        },
      },
    });

    const result = await getFallbackApisOrExit(undefined, apisConfig);

    expect(process.stderr.write).toHaveBeenCalledTimes(0);
    expect(result).toStrictEqual([
      {
        alias: 'main',
        path: 'https://someLinkt/petstore.yaml?main',
        output: undefined,
      },
    ]);
  });

  it('should return the files that a wildcard matches, sorted by path', async () => {
    const specFiles = ['spec2.yaml', 'spec1.yaml'];

    vi.mocked(fs.existsSync).mockImplementation((path) => specFiles.includes(path.toString()));
    vi.spyOn(glob, 'glob').mockImplementation(async () => specFiles);

    const apisConfig = await openapiCore.createConfig();

    const result = await getFallbackApisOrExit(['./*.yaml'], apisConfig);

    expect(process.stderr.write).toHaveBeenCalledTimes(0);
    expect(process.exit).toHaveBeenCalledTimes(0);
    expect(result).toStrictEqual([
      {
        alias: undefined,
        path: 'spec1.yaml',
      },
      {
        alias: undefined,
        path: 'spec2.yaml',
      },
    ]);
  });

  it('should find alias by filename', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => true);
    const config: Config = {
      resolvedConfig: {
        apis: {
          main: {
            root: 'test.yaml',
          } as ResolvedApiConfig,
        },
      },
      resolve: {} as ResolveConfig,
    } as Partial<Config> as Config;
    const entry = await getFallbackApisOrExit(['./test.yaml'], config);
    expect(entry).toEqual([{ path: './test.yaml', alias: 'main' }]);
  });

  it('should find alias by filename when config is in different directory', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => true);
    const config: Config = {
      resolvedConfig: {
        apis: {
          main: {
            root: '../test.yaml',
          } as ResolvedApiConfig,
        },
      },
      configPath: 'nested-folder/redocly.yaml',
      resolve: {} as ResolveConfig,
    } as Partial<Config> as Config;
    const entry = await getFallbackApisOrExit(['./test.yaml'], config);
    expect(entry).toEqual([{ path: './test.yaml', alias: 'main' }]);
  });

  it('should return apis from config with paths and outputs resolved relatively to the config location', async () => {
    vi.mocked(fs.existsSync).mockImplementationOnce(() => true);
    const config: Config = {
      resolvedConfig: {
        apis: {
          main: {
            root: 'test.yaml',
            output: 'output/test.yaml',
          } as ResolvedApiConfig,
        },
      },
      configPath: 'project-folder/redocly.yaml',
      resolve: {} as ResolveConfig,
    } as Partial<Config> as Config;
    const entry = await getFallbackApisOrExit(undefined, config);
    expect(entry).toEqual([
      {
        path: expect.stringMatching(/project-folder\/test\.yaml$/),
        output: expect.stringMatching(/project-folder\/output\/test\.yaml$/),
        alias: 'main',
      },
    ]);
  });
});

describe('langToExt', () => {
  it.each([
    ['php', '.php'],
    ['c#', '.cs'],
    ['shell', '.sh'],
    ['curl', '.sh'],
    ['bash', '.sh'],
    ['javascript', '.js'],
    ['js', '.js'],
    ['python', '.py'],
    ['c', '.c'],
    ['c++', '.cpp'],
    ['coffeescript', '.litcoffee'],
    ['dart', '.dart'],
    ['elixir', '.ex'],
    ['go', '.go'],
    ['groovy', '.groovy'],
    ['java', '.java'],
    ['kotlin', '.kt'],
    ['objective-c', '.m'],
    ['perl', '.pl'],
    ['powershell', '.ps1'],
    ['ruby', '.rb'],
    ['rust', '.rs'],
    ['scala', '.sc'],
    ['swift', '.swift'],
    ['typescript', '.ts'],
    ['tsx', '.tsx'],
  ])('should infer file extension from lang - %s', (lang, expected) => {
    expect(langToExt(lang)).toBe(expected);
  });

  it('should ignore case when inferring file extension', () => {
    expect(langToExt('JavaScript')).toBe('.js');
  });
});

describe('sortTopLevelKeys', () => {
  it('should sort oas3 top level keys', () => {
    const openApi: openapiCore.Oas3Definition = {
      openapi: '3.0.0',
      components: {},
      security: [],
      tags: [],
      servers: [],
      paths: {},
      info: { title: 'Test', version: '1.0.0' },
      externalDocs: { url: 'https://example.com' },
      // @ts-expect-error - webhooks is not part of Oas3Definition
      webhooks: {},
      'x-webhooks': {},
      jsonSchemaDialect: '',
    };
    const orderedKeys = [
      'openapi',
      'info',
      'jsonSchemaDialect',
      'servers',
      'security',
      'tags',
      'externalDocs',
      'paths',
      'webhooks',
      'x-webhooks',
      'components',
    ];
    const result = sortTopLevelKeys(openApi);

    Object.keys(result).forEach((key, index) => {
      expect(key).toEqual(orderedKeys[index]);
    });
  });

  it('should sort oas2 top level keys', () => {
    const openApi = {
      swagger: '2.0.0',
      security: [],
      tags: [],
      paths: {},
      info: {},
      externalDocs: {},
      host: '',
      basePath: '',
      securityDefinitions: [],
      schemes: [],
      consumes: [],
      parameters: [],
      produces: [],
      definitions: [],
      responses: [],
    } as any;
    const orderedKeys = [
      'swagger',
      'info',
      'host',
      'basePath',
      'schemes',
      'consumes',
      'produces',
      'security',
      'tags',
      'externalDocs',
      'paths',
      'definitions',
      'parameters',
      'responses',
      'securityDefinitions',
    ];
    const result = sortTopLevelKeys(openApi);

    Object.keys(result).forEach((key, index) => {
      expect(key).toEqual(orderedKeys[index]);
    });
  });

  it('should sort asyncapi2 top level keys', () => {
    const asyncApi: openapiCore.Async2Definition = {
      asyncapi: '2.0.0',
      servers: {},
      channels: {},
      components: {},
      tags: [],
      info: { title: 'Test', version: '1.0.0' },
      externalDocs: {},
      defaultContentType: 'application/json',
    };
    const orderedKeys = [
      'asyncapi',
      'info',
      'externalDocs',
      'tags',
      'defaultContentType',
      'servers',
      'channels',
      'components',
    ];
    const result = sortTopLevelKeys(asyncApi);

    Object.keys(result).forEach((key, index) => {
      expect(key).toEqual(orderedKeys[index]);
    });
  });

  it('should sort asyncapi3 top level keys', () => {
    const asyncApi: openapiCore.Async3Definition = {
      asyncapi: '3.0.0',
      channels: {},
      info: { title: 'Test', version: '1.0.0' },
      servers: {},
      components: {},
      operations: {},
      defaultContentType: 'application/json',
    };
    const orderedKeys = [
      'asyncapi',
      'info',
      'defaultContentType',
      'servers',
      'channels',
      'operations',
      'components',
    ];
    const result = sortTopLevelKeys(asyncApi);

    Object.keys(result).forEach((key, index) => {
      expect(key).toEqual(orderedKeys[index]);
    });
  });
});

describe('handleErrors', () => {
  const ref = 'openapi/test.yaml';

  const redColoretteMocks = vi.mocked(red);
  const blueColoretteMocks = vi.mocked(blue);

  beforeEach(() => {
    vi.spyOn(process, 'exit').mockImplementation((code) => code as never);
    redColoretteMocks.mockImplementation((text) => text as string);
    blueColoretteMocks.mockImplementation((text) => text as string);
  });

  it('should handle ResolveError', () => {
    const resolveError = new ResolveError(new Error('File not found.'));
    expect(() => handleError(resolveError, ref)).toThrow(
      new HandledError(
        `Failed to resolve API description at openapi/test.yaml:\n\n  - File not found.`
      )
    );
  });

  it('should handle YamlParseError', () => {
    const yamlParseError = new YamlParseError(new Error('Invalid yaml.'), {} as any);
    expect(() => handleError(yamlParseError, ref)).toThrow(
      new HandledError(`Failed to parse API description at openapi/test.yaml:\n\n  - Invalid yaml.`)
    );
  });

  it('should handle CircularJSONNotSupportedError', () => {
    const circularError = new CircularJSONNotSupportedError(new Error('Circular json'));
    expect(() => handleError(circularError, ref)).toThrow(
      new HandledError(
        `Detected circular reference which can't be converted to JSON.\n` +
          `Try to use ${blue('yaml')} output or remove ${blue('--dereferenced')}.`
      )
    );
  });

  it('should handle SyntaxError', () => {
    const testError = new SyntaxError('Unexpected identifier');
    testError.stack = 'test stack';
    expect(() => handleError(testError, ref)).toThrow(
      new HandledError('Syntax error: Unexpected identifier test stack')
    );
  });

  it('should throw unknown error', () => {
    const testError = new Error('Test error.');
    expect(() => handleError(testError, ref)).toThrow(
      new HandledError(`Something went wrong when processing openapi/test.yaml:\n\n  - Test error.`)
    );
  });
});

describe('checkIfRulesetExist', () => {
  beforeEach(() => {
    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null) => code as never);
  });

  it('should throw an error if rules are not provided', () => {
    vi.mocked(red).mockImplementation((text) => text as string);

    const rules = {
      oas2: {},
      oas3_0: {},
      oas3_1: {},
      oas3_2: {},
      async2: {},
      async3: {},
      arazzo1: {},
      arazzo1_1: {},
      overlay1: {},
      openrpc1: {},
      graphql: {},
    };
    expect(() => checkIfRulesetExist(rules)).toThrow(
      '⚠️ No rules were configured. Learn how to configure rules: https://redocly.com/docs/cli/rules/'
    );
  });

  it('should not throw an error if rules are provided', () => {
    const rules = {
      oas2: { 'operation-4xx-response': 'error' as openapiCore.RuleConfig },
      oas3_0: {},
      oas3_1: {},
      oas3_2: {},
      async2: {},
      async3: {},
      arazzo1: {},
      arazzo1_1: {},
      overlay1: {},
      openrpc1: {},
      graphql: {},
    };
    expect(() => checkIfRulesetExist(rules)).not.toThrow();
  });

  it('should not throw an error if only `arazzo1_1` rules are provided', () => {
    const rules = {
      oas2: {},
      oas3_0: {},
      oas3_1: {},
      oas3_2: {},
      async2: {},
      async3: {},
      arazzo1: {},
      arazzo1_1: { 'workflowId-unique': 'error' as openapiCore.RuleConfig },
      overlay1: {},
      openrpc1: {},
      graphql: {},
    };
    expect(() => checkIfRulesetExist(rules)).not.toThrow();
  });
});

describe('cleanColors', () => {
  it('should remove colors from string', () => {
    const stringWithColors = `String for ${red('test')}`;
    const result = cleanColors(stringWithColors);

    expect(result).not.toMatch(/\x1b\[\d+m/g);
  });
});

describe('cleanArgs', () => {
  beforeEach(async () => {
    const realFs: typeof fs = await vi.importActual('node:fs');
    vi.spyOn(fs, 'existsSync').mockImplementation((value) =>
      realFs.existsSync(path.resolve(__dirname, value as string))
    );
    vi.spyOn(fs, 'statSync').mockImplementation((value) =>
      realFs.statSync(path.resolve(__dirname, value as string))
    );
  });
  it('should remove potentially sensitive data from parsed args', () => {
    const parsedArgs = {
      config: './fixtures/redocly.yaml',
      apis: ['main@v1', 'fixtures/openapi.yaml', 'http://some.url/openapi.yaml'],
      format: 'codeframe',
      input: 'some-input',
      mtls: {
        'https://example.com': {
          clientCert: 'some-client-cert',
          clientKey: 'some-client-key',
          caCert: 'some-ca-cert',
        },
      },
    };
    const rawArgs = [
      'redocly',
      'bundle',
      'main@v1',
      'fixtures/openapi.yaml',
      'http://some.url/openapi.yaml',
      '--config=fixtures/redocly.yaml',
      '--format=codeframe',
      '--input=some-input',
      '--mtls={"https://example.com": {"clientCert": "some-client-cert", "clientKey": "some-client-key", "caCert": "some-ca-cert"}}',
    ];
    const result = cleanArgs(parsedArgs, rawArgs, {});
    expect(result.arguments).toEqual(
      JSON.stringify({
        config: 'file-yaml',
        apis: ['main@v1', 'file-yaml', 'http://url'],
        format: 'codeframe',
        input: '***',
        mtls: {
          'https://example.com': {
            clientCert: '***',
            clientKey: '***',
            caCert: '***',
          },
        },
      })
    );
  });

  it('should remove the paths that do not exist and the names of custom generators', () => {
    const parsedArgs = {
      api: 'missing/openapi.yaml',
      output: '/home/user/project/out/client.py',
      report: './reports/new',
      traffic: 'customer/traffic.ndjson',
      setup: '/home/user/project/setup',
      'server-url': '/v1',
      branch: 'release/v2.x',
      generator: ['python', '@acme/redocly-generator'],
    };
    const rawArgs = [
      'generate-client',
      'missing/openapi.yaml',
      '--output',
      '/home/user/project/out/client.py',
      '--report=./reports/new',
      '--traffic',
      'customer/traffic.ndjson',
      '--setup',
      '/home/user/project/setup',
      '--server-url',
      '/v1',
      '--branch',
      'release/v2.x',
      '--generator',
      'python',
      '--generator',
      '@acme/redocly-generator',
    ];
    expect(cleanArgs(parsedArgs, rawArgs, {})).toEqual({
      arguments: JSON.stringify({
        api: 'file-yaml',
        output: 'file-py',
        report: 'path',
        traffic: 'file-ndjson',
        setup: 'path',
        'server-url': '/v1',
        branch: 'release/v2.x',
        generator: ['python', 'custom'],
      }),
      raw_input:
        'generate-client file-yaml --output file-py --report=path --traffic file-ndjson --setup path --server-url /v1 --branch release/v2.x --generator python --generator custom',
    });
  });

  it('should remove potentially sensitive data from raw CLI input', () => {
    const rawInput = [
      'redocly',
      'bundle',
      'api-name@api-version',
      './fixtures/openapi.yaml',
      'http://some.url/openapi.yaml',
      '--config=fixtures/redocly.yaml',
      '--output',
      'fixtures',
      '--mtls={"https://example.com": {"clientCert": "some-client-cert", "clientKey": "some-client-key", "caCert": "some-ca-cert"}}',
      '--organization',
      'my-org',
      '--input',
      'timeout=10000',
      '--input',
      '{"apiKey":"some=111=1111"}',
    ];
    const parsedArgs = {
      apis: ['./fixtures/openapi.yaml', 'http://some.url/openapi.yaml'],
      input: ['timeout=10000', '{"apiKey":"some=111=1111"}'],
      organization: 'my-org',
      mtls: {
        'https://example.com': {
          clientCert: 'some-client-cert',
          clientKey: 'some-client-key',
          caCert: 'some-ca-cert',
        },
      },
      config: 'fixtures/redocly.yaml',
      output: 'fixtures',
    };
    const result = cleanArgs(parsedArgs, rawInput, {});
    expect(result.raw_input).toEqual(
      'redocly bundle api-name@api-version file-yaml http://url --config=file-yaml --output folder --mtls={"https://example.com": {"clientCert": "***", "clientKey": "***", "caCert": "***"}} --organization *** --input *** --input ***'
    );
    expect(result.arguments).toEqual(
      JSON.stringify({
        apis: ['file-yaml', 'http://url'],
        input: '***',
        organization: '***',
        mtls: {
          'https://example.com': {
            clientCert: '***',
            clientKey: '***',
            caCert: '***',
          },
        },
        config: 'file-yaml',
        output: 'folder',
      })
    );
  });

  it('should remove server values from parsed args and raw CLI input', () => {
    const serverValue =
      'cafe-api=https://example.com/api-endpoint,another-api=https://example.com/another-api';
    const rawInput = [
      'redocly',
      'respect',
      './fixtures/openapi.yaml',
      '--server',
      serverValue,
      '-S',
      serverValue,
    ];
    const parsedArgs = {
      files: ['./fixtures/openapi.yaml'],
      server: serverValue,
      S: serverValue,
      'max-steps': 100,
      'max-fetch-timeout': 100,
      'execution-timeout': 100,
      'no-secrets-masking': false,
    };
    const result = cleanArgs(parsedArgs, rawInput, { server: ['S'], S: ['server'] });

    expect(result.raw_input).toEqual('redocly respect file-yaml --server *** -S ***');
    expect(result.arguments).toEqual(
      JSON.stringify({
        files: ['file-yaml'],
        server: '***',
        S: '***',
        'max-steps': 100,
        'max-fetch-timeout': 100,
        'execution-timeout': 100,
        'no-secrets-masking': false,
      })
    );
  });

  it('should preserve safe data from raw CLI input', () => {
    const rawInput = [
      'redocly',
      'lint',
      './fixtures/openapi.json',
      '--format',
      'stylish',
      '--extends=minimal',
      '--skip-rule',
      'operation-4xx-response',
    ];
    const parsedArgs = {
      apis: ['./fixtures/openapi.json'],
      format: 'stylish',
      extends: 'minimal',
      'skip-rule': ['operation-4xx-response'],
    };
    const result = cleanArgs(parsedArgs, rawInput, {});

    expect(result.raw_input).toEqual(
      'redocly lint file-json --format stylish --extends=minimal --skip-rule operation-4xx-response'
    );

    expect(result.arguments).toEqual(
      JSON.stringify({
        apis: ['file-json'],
        format: 'stylish',
        extends: 'minimal',
        'skip-rule': ['operation-4xx-response'],
      })
    );
  });

  it('should not mangle the raw CLI input when a cleaned argument is an empty string', () => {
    const rawInput = ['redocly', 'bundle', './fixtures/openapi.yaml', '--output='];
    const parsedArgs = { apis: ['./fixtures/openapi.yaml'], output: '', o: '' };

    const result = cleanArgs(parsedArgs, rawInput, { output: ['o'], o: ['output'] });

    expect(result.raw_input).toEqual('redocly bundle file-yaml --output=');
    expect(result.arguments).toEqual(JSON.stringify({ apis: ['file-yaml'], output: '', o: '' }));
  });

  it('should not mangle the raw CLI input when a cleaned argument is a single character', () => {
    const rawInput = ['redocly', 'bundle', './fixtures/openapi.yaml', '-o', '-'];
    const parsedArgs = { apis: ['./fixtures/openapi.yaml'], output: '-', o: '-' };

    const result = cleanArgs(parsedArgs, rawInput, { output: ['o'], o: ['output'] });

    expect(result.raw_input).toEqual('redocly bundle file-yaml -o -');
    expect(result.arguments).toEqual(JSON.stringify({ apis: ['file-yaml'], output: '-', o: '-' }));
  });

  it('should clean the short form of the output option in the same way as the long form', () => {
    const rawInput = ['redocly', 'bundle', './fixtures/openapi.yaml', '-o', 'fixtures'];
    const parsedArgs = { apis: ['./fixtures/openapi.yaml'], output: 'fixtures', o: 'fixtures' };

    const result = cleanArgs(parsedArgs, rawInput, { output: ['o'], o: ['output'] });

    expect(result.raw_input).toEqual('redocly bundle file-yaml -o folder');
    expect(result.arguments).toEqual(
      JSON.stringify({ apis: ['file-yaml'], output: 'folder', o: 'folder' })
    );
  });

  it('should remove the commit author and the organization from parsed args and raw CLI input', () => {
    const author = 'Jane Doe <jane.doe@example.com>';
    const rawInput = [
      'redocly',
      'push',
      './fixtures/openapi.yaml',
      '-o',
      'my-org',
      '--author',
      author,
    ];
    const parsedArgs = {
      files: ['./fixtures/openapi.yaml'],
      organization: 'my-org',
      o: 'my-org',
      project: 'my-project',
      'mount-path': '/docs',
      branch: 'main',
      'default-branch': 'main',
      author,
      a: author,
      message: 'Update the docs',
    };

    const result = cleanArgs(parsedArgs, rawInput, {
      organization: ['o'],
      o: ['organization'],
      author: ['a'],
      a: ['author'],
    });

    expect(result.raw_input).toEqual('redocly push file-yaml -o *** --author ***');
    expect(result.arguments).toEqual(
      JSON.stringify({
        files: ['file-yaml'],
        organization: '***',
        o: '***',
        project: 'my-project',
        'mount-path': '/docs',
        branch: 'main',
        'default-branch': 'main',
        author: '***',
        a: '***',
        message: 'Update the docs',
      })
    );
  });

  it('should hide the operation arguments of the `request` command', () => {
    const operationArgs = ['createCustomer', '--name', 'Ann', '--full-name', 'Annabel'];
    const result = cleanArgs(
      { api: 'https://example.com/openapi.yaml', operationArgs },
      ['request', 'https://example.com/openapi.yaml', ...operationArgs],
      {}
    );

    expect(result.raw_input).toEqual('request https://url *** *** *** *** ***');
    expect(JSON.parse(result.arguments)).toEqual({ api: 'https://url', operationArgs: '***' });
  });

  it('should remove the organization of a new project from parsed args and raw CLI input', () => {
    const result = cleanArgs(
      { new: true, org: 'my-org', format: 'stylish' },
      ['project', 'publish', '--new', '--org', 'my-org'],
      {}
    );

    expect(result).toEqual({
      arguments: JSON.stringify({ new: true, org: '***', format: 'stylish' }),
      raw_input: 'project publish --new --org ***',
    });
  });

  it.each([
    [
      ['project', 'publish', 'fixtures', '--project', 'my-org/docs'],
      { project: 'my-org/docs', path: 'fixtures' },
      'project publish folder --project ***/docs',
      { project: '***/docs', path: 'folder' },
    ],
    [
      ['project', 'status', '--project=my-org/docs'],
      { project: 'my-org/docs' },
      'project status --project=***/docs',
      { project: '***/docs' },
    ],
    [
      [
        'project',
        'clone',
        'org_01h1s5z6vf2mm1mz3hevnn9va7/prj_01hh1t9sa6gwfv5naz04gr7ehm',
        'my-docs',
      ],
      {
        project: 'org_01h1s5z6vf2mm1mz3hevnn9va7/prj_01hh1t9sa6gwfv5naz04gr7ehm',
        directory: 'my-docs',
      },
      'project clone ***/prj_01hh1t9sa6gwfv5naz04gr7ehm my-docs',
      { project: '***/prj_01hh1t9sa6gwfv5naz04gr7ehm', directory: 'my-docs' },
    ],
    [
      ['project', 'clone', 'app.example.com/org/my-org/project/docs'],
      { project: 'app.example.com/org/my-org/project/docs' },
      'project clone ***/docs',
      { project: '***/docs' },
    ],
    [
      ['push', 'fixtures', '--project', 'docs'],
      { project: 'docs', p: 'docs', files: ['fixtures'] },
      'push folder --project docs',
      { project: 'docs', p: 'docs', files: ['folder'] },
    ],
  ])('should keep only the project of `%s`', (rawInput, parsedArgs, raw_input, cleanedArgs) => {
    expect(cleanArgs(parsedArgs, rawInput, { project: ['p'], p: ['project'] })).toEqual({
      arguments: JSON.stringify(cleanedArgs),
      raw_input,
    });
  });

  it('should hide the headers', () => {
    const header = ['X-Key: secret', 'X-Key: secret-token'];
    const result = cleanArgs(
      { 'server-url': 'https://example.com/mcp', output: 'openapi.yaml', check: false, header },
      ['introspect-mcp', '-H', header[0], '-H', header[1]],
      { header: ['H'] }
    );

    expect(result.raw_input).toEqual('introspect-mcp -H *** -H ***');
    expect(result.arguments).toEqual(
      JSON.stringify({
        'server-url': 'https://url',
        output: 'file-yaml',
        check: false,
        header: '***',
      })
    );
  });

  it('should hide a header that contains the value of another option', () => {
    const serverUrl = 'https://example.com/mcp';
    const header = [`X-Key: ${serverUrl} secret-token`];
    const result = cleanArgs(
      { 'server-url': serverUrl, output: 'openapi.yaml', check: false, header },
      ['introspect-mcp', serverUrl, '-H', ...header],
      { header: ['H'] }
    );

    expect(result.raw_input).toEqual('introspect-mcp https://url -H ***');
  });

  it('should hide the command that starts an MCP server', () => {
    const command = 'npx -y my-mcp-server --api-key secret-token';
    const result = cleanArgs(
      { command, output: 'openapi.yaml', check: false },
      ['introspect-mcp', '--command', command],
      {}
    );

    expect(result.raw_input).toEqual('introspect-mcp --command ***');
    expect(JSON.parse(result.arguments)).toEqual({
      command: '***',
      output: 'file-yaml',
      check: false,
    });
  });
});

describe('validateFileExtension', () => {
  it('should return current file extension', () => {
    expect(getAndValidateFileExtension('test.json')).toEqual('json');
  });

  it('should return yaml and print warning if file extension does not supported', () => {
    const stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.mocked(yellow).mockImplementation((text) => text as string);

    expect(getAndValidateFileExtension('test.xml')).toEqual('yaml');
    expect(stderrMock).toHaveBeenCalledWith(`Unsupported file extension: xml. Using yaml.\n`);
  });
});

describe('writeToFileByExtension', () => {
  beforeEach(() => {
    vi.mocked(yellow).mockImplementation((text) => text as string);
  });

  it('should call stringifyYaml function', () => {
    writeToFileByExtension('test data', 'test.yaml');
    expect(openapiCore.stringifyYaml).toHaveBeenCalledWith('test data', {
      noRefs: false,
      lineWidth: -1,
    });
    expect(process.stderr.write).toHaveBeenCalledWith(`test data`);
  });

  it('should call JSON.stringify function', () => {
    const stringifySpy = vi.spyOn(JSON, 'stringify').mockImplementation((data) => data);
    writeToFileByExtension('test data', 'test.json');
    expect(stringifySpy).toHaveBeenCalledWith('test data', null, 2);
    expect(process.stderr.write).toHaveBeenCalledWith(`test data`);
  });
});

describe('runtime platform', () => {
  describe('sanitizePath', () => {
    test.each([
      ['C:\\Program Files\\App', 'C:\\Program Files\\App'],
      ['/usr/local/bin/app', '/usr/local/bin/app'],
      ['invalid|path?name*', 'invalidpathname'],
      ['', ''],
      ['<>:"|?*', ':'],
      ['C:/Program Files\\App', 'C:/Program Files\\App'],
      ['path\nname\r', 'pathname'],
      ['/usr/local; rm -rf /', '/usr/local rm -rf /'],
      ['C:\\data&& dir', 'C:\\data dir'],
    ])('should sanitize path %s to %s', (input, expected) => {
      expect(sanitizePath(input)).toBe(expected);
    });
  });

  describe('sanitizeLocale', () => {
    test.each([
      ['en-US', 'en-US'],
      ['fr_FR', 'fr_FR'],
      ['en<>US', 'enUS'],
      ['fr@FR', 'fr@FR'],
      ['en_US@#$%', 'en_US@'],
      [' en-US ', 'en-US'],
      ['', ''],
    ])('should sanitize locale %s to %s', (input, expected) => {
      expect(sanitizeLocale(input)).toBe(expected);
    });
  });

  describe('getPackageRunner', () => {
    it('should run the package with npx through a shell on Windows', () => {
      vi.spyOn(process, 'platform', 'get').mockReturnValueOnce('win32');

      const runner = getPackageRunner('@redocly/realm');

      expect(runner).toEqual({
        command: 'npx.cmd',
        args: ['-y', '@redocly/realm'],
        env: process.env,
        sanitize: expect.any(Function),
        shell: true,
      });
      expect(runner.sanitize('a&&b', sanitizePath)).toBe('ab');
    });

    it('should run the package with npx on other platforms', () => {
      vi.spyOn(process, 'platform', 'get').mockReturnValueOnce('linux');

      const runner = getPackageRunner('@redocly/realm');

      expect(runner).toEqual({
        command: 'npx',
        args: ['-y', '@redocly/realm'],
        env: process.env,
        sanitize: expect.any(Function),
        shell: false,
      });
      expect(runner.sanitize('a&&b', sanitizePath)).toBe('a&&b');
    });

    it('should run the package with the embedded Bun runtime in the standalone binary', () => {
      Object.defineProperty(process.versions, 'bun', { value: '1.4.4', configurable: true });

      try {
        expect(getPackageRunner('@redocly/framework')).toEqual({
          command: process.execPath,
          args: ['x', '--bun', '@redocly/framework'],
          env: { ...process.env, BUN_BE_BUN: '1' },
          sanitize: expect.any(Function),
          shell: false,
        });
      } finally {
        Reflect.deleteProperty(process.versions, 'bun');
      }
    });
  });
});
