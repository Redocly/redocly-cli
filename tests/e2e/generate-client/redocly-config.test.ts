// generate-client reads its settings from a `redocly.yaml` `client` block (top-level
// shared defaults) and per-API `apis.<name>.client` / `clientOutput`. Invocation modes:
// fan-out (no arg, over apis with a `client` block) and an `apis:` alias or file path,
// resolved like `bundle`/`lint`. CLI flags override the config.
// Each case below is one redocly.yaml, the arguments, and what the run must produce.
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { outdent } from 'outdent';

import { cleanupOutput, runCommandResult, type CommandResult } from '../helpers.js';
import { cliEntry, repoRoot } from './helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const fixture = join(repoRoot, 'resources/cafe.yaml');

type ConfigCase = {
  name: string;
  /** The redocly.yaml of the project. */
  config: string;
  /** The arguments after `generate-client`. */
  args: string[];
  /** The expected exit code: 0 for a generated client, 1 for a rejected config. */
  status: number;
  /** An openapi.yaml for the project. The default is the cafe description. */
  openapi?: string;
  /** More files of the project, by their path. */
  projectFiles?: Record<string, string>;
  /** Files that must exist after the run, relative to the project. */
  files?: string[];
  /** Files that must not exist after the run. */
  missingFiles?: string[];
  /** Text that a generated file must contain. */
  contains?: { file: string; text: string }[];
  /** Text that a generated file must not contain. */
  notContains?: { file: string; text: string }[];
  /**
   * Text that stderr must contain: a warning, or an error with text that a snapshot cannot hold,
   * such as the text of an error of Node.js.
   */
  stderr?: string[];
};

/** A run that the command rejects with exit code 1. */
type RejectedCase = Pick<
  ConfigCase,
  'name' | 'config' | 'args' | 'openapi' | 'projectFiles' | 'missingFiles'
> & {
  /** The name of the snapshot of everything that the command prints. */
  output: string;
};

const MENU_WITH_MISSING_REF = outdent`
  openapi: 3.1.0
  info:
    title: Redocly Cafe
    version: 1.0.0
  paths:
    /menu:
      get:
        operationId: listMenuItems
        responses:
          '200':
            description: The menu.
            content:
              application/json:
                schema:
                  $ref: ./missing.yaml
`;

const MENU_WITHOUT_SECURITY = outdent`
  openapi: 3.1.0
  info:
    title: Redocly Cafe menu
    version: 1.0.0
  paths:
    /menu:
      get:
        operationId: listMenuItems
        responses:
          '204':
            description: No content.
`;

/** A config with one `cafe` api whose client block sets the given serverUrl. */
function configWithServerUrl(serverUrl: string): string {
  return outdent`
    apis:
      cafe:
        root: ./openapi.yaml
        clientOutput: ./out.ts
        client:
          generators: [typescript]
          serverUrl: "${serverUrl}"
  `;
}

/** A config with one `cafe` api that writes to the `out` folder with the given generator. */
function configWithGenerator(generator: string): string {
  return outdent`
    apis:
      cafe:
        root: ./openapi.yaml
        clientOutput: ./out/client.ts
        client:
          generators: [${generator}]
  `;
}

const cases: ConfigCase[] = [
  {
    // `outputOnly` opts in with `clientOutput` alone; `lintOnly` has neither, so the fan-out skips it.
    // The clientOutput-only api inherits the top-level `client` defaults.
    name: 'fan-out (no arg) builds every api with a `client` block or `clientOutput`',
    config: outdent`
      client:
        generators: [typescript]
        serverUrl: https://shared.example.com
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./src/cafe.ts
          client:
            generators: [typescript]
        outputOnly:
          root: ./openapi.yaml
          clientOutput: ./src/output-only.ts
        lintOnly:
          root: ./openapi.yaml
    `,
    args: [],
    status: 0,
    files: ['src/cafe.ts'],
    missingFiles: ['lintOnly.client.ts'],
    contains: [{ file: 'src/output-only.ts', text: 'serverUrl: "https://shared.example.com"' }],
  },
  {
    name: 'defaults the output to `<name>.client.ts` in the config dir when clientOutput is omitted',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          client:
            generators: [typescript]
    `,
    args: [],
    status: 0,
    files: ['cafe.client.ts'],
  },
  {
    name: 'an `apis:` alias uses its own client block and clientOutput',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [typescript]
            serverUrl: https://per-api.example.com
    `,
    args: ['cafe'],
    status: 0,
    contains: [{ file: 'out.ts', text: 'serverUrl: "https://per-api.example.com"' }],
  },
  {
    name: 'an alias without a client block falls back to the top-level block',
    config: outdent`
      client:
        generators: [typescript]
        serverUrl: https://top-level.example.com
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
    `,
    args: ['cafe'],
    status: 0,
    contains: [{ file: 'out.ts', text: 'serverUrl: "https://top-level.example.com"' }],
  },
  {
    name: "a file path that matches an api root uses that api's block (like `bundle`)",
    config: outdent`
      client:
        generators: [typescript]
        serverUrl: https://top-level.example.com
      apis:
        cafe:
          root: ./openapi.yaml
          client:
            generators: [typescript]
            serverUrl: https://per-api.example.com
    `,
    args: ['./openapi.yaml', '--output', './matched.ts'],
    status: 0,
    contains: [{ file: 'matched.ts', text: 'serverUrl: "https://per-api.example.com"' }],
  },
  {
    name: 'a file path that matches an api root does not take its clientOutput',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [typescript]
            serverUrl: https://per-api.example.com
    `,
    args: ['./openapi.yaml'],
    status: 0,
    missingFiles: ['out.ts'],
    contains: [{ file: 'openapi.client.ts', text: 'serverUrl: "https://per-api.example.com"' }],
  },
  {
    name: 'a file path that matches no api root uses the top-level block',
    config: outdent`
      client:
        generators: [typescript]
        serverUrl: https://top-level.example.com
      apis:
        cafe:
          root: ./openapi.yaml
          client:
            generators: [typescript]
            serverUrl: https://per-api.example.com
    `,
    args: [fixture, '--output', './unmatched.ts'],
    status: 0,
    contains: [{ file: 'unmatched.ts', text: 'serverUrl: "https://top-level.example.com"' }],
  },
  {
    name: 'a CLI flag overrides the client block',
    config: configWithServerUrl('https://per-api.example.com'),
    args: ['cafe', '--server-url', 'https://flag.example.com'],
    status: 0,
    contains: [{ file: 'out.ts', text: 'serverUrl: "https://flag.example.com"' }],
  },
  {
    name: 'a CLI flag replaces a value of the client block that the command cannot use',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [./missing-generator.mjs]
            setup: https://cdn.example.com/setup.ts
    `,
    projectFiles: { 'setup.ts': 'export default {};\n' },
    args: ['cafe', '--generator', 'typescript', '--setup', './setup.ts'],
    status: 0,
    files: ['out.ts'],
  },
  {
    name: 'a root-relative serverUrl is accepted',
    config: configWithServerUrl('/v1'),
    args: ['cafe'],
    status: 0,
    contains: [{ file: 'out.ts', text: 'serverUrl: "/v1"' }],
  },
  {
    // An api with its own `client` uses that block as a whole: default throw mode, no zod module.
    name: 'a per-api client block replaces the top-level one (no field-by-field merging)',
    config: outdent`
      client:
        generators: [typescript, zod]
        errorMode: result
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            argsStyle: flat
    `,
    args: ['cafe'],
    status: 0,
    contains: [{ file: 'out.ts', text: 'argsStyle: "flat"' }],
    notContains: [{ file: 'out.ts', text: 'errorMode: "result"' }],
    missingFiles: ['out.zod.ts'],
  },
  {
    name: 'a per-api block drives split output and extra generators',
    config: outdent`
      apis:
        realm:
          root: ./openapi.yaml
          clientOutput: ./out/client.ts
          client:
            generators: [typescript, zod]
            outputMode: split
    `,
    args: ['realm'],
    status: 0,
    files: ['out/client.ts', 'out/client.schemas.ts', 'out/client.zod.ts'],
  },
  {
    // The client returns results, and the wrapper beside it throws: one error mode per
    // `client` block no longer blocks the pair.
    name: 'a result-mode client generates beside its tanstack-query wrapper',
    config: outdent`
      client:
        generators:
          - typescript
          - tanstack-query
        outputMode: split
        errorMode: result
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./src/openapi.ts
    `,
    args: [],
    status: 0,
    files: ['src/openapi.ts', 'src/openapi.schemas.ts'],
    contains: [
      { file: 'src/openapi.ts', text: 'errorMode: "result"' },
      { file: 'src/openapi.tanstack.ts', text: 'unwrapResult(instance.' },
    ],
  },
  {
    // The client is generated from the api's resolved config, so a per-api `remove-x-internal`
    // decorator strips the x-internal operation before the client is built.
    name: "applies the api's per-alias decorators to the input before generating",
    openapi: outdent`
      openapi: 3.1.0
      info: { title: T, version: 1.0.0 }
      paths:
        /public:
          get: { operationId: getPublic, responses: { 200: { description: ok } } }
        /secret:
          get: { operationId: getSecret, x-internal: true, responses: { 200: { description: ok } } }
    `,
    config: outdent`
      apis:
        main:
          root: ./openapi.yaml
          clientOutput: ./client.ts
          decorators:
            remove-x-internal: on
          client:
            generators: [typescript]
    `,
    args: ['main'],
    status: 0,
    contains: [{ file: 'client.ts', text: 'getPublic' }],
    notContains: [{ file: 'client.ts', text: 'getSecret' }],
  },
  {
    name: 'checks the description after its decorators',
    openapi: outdent`
      openapi: 3.1.0
      info: { title: T, version: 1.0.0 }
      paths:
        /public:
          get: { operationId: getPublic, responses: { 200: { description: ok } } }
        /secret:
          get: { operationId: getSecret, x-internal: true, parameters: none }
    `,
    config: outdent`
      apis:
        main:
          root: ./openapi.yaml
          clientOutput: ./client.ts
          decorators:
            remove-x-internal: on
    `,
    args: ['main'],
    status: 0,
    contains: [{ file: 'client.ts', text: 'getPublic' }],
  },
  {
    name: 'applies a decorator to the description once',
    openapi: outdent`
      openapi: 3.1.0
      info: { title: T, version: 1.0.0 }
      servers:
        - url: https://api.cafe.example
      paths:
        /menu:
          get: { operationId: listMenuItems, responses: { 204: { description: ok } } }
    `,
    config: outdent`
      plugins:
        - ./version-plugin.mjs
      apis:
        main:
          root: ./openapi.yaml
          clientOutput: ./client.ts
          decorators:
            version/add-version-to-server: on
    `,
    projectFiles: {
      'version-plugin.mjs': outdent`
        export default function versionPlugin() {
          return {
            id: 'version',
            decorators: {
              oas3: {
                'add-version-to-server': () => ({
                  Server: {
                    leave(server) {
                      server.url += '/v2';
                    },
                  },
                }),
              },
            },
          };
        }
      `,
    },
    args: ['main'],
    status: 0,
    contains: [{ file: 'client.ts', text: 'https://api.cafe.example/v2' }],
    notContains: [{ file: 'client.ts', text: '/v2/v2' }],
  },
  {
    name: 'warns on a removed `facade` key (config struct rule) but still generates',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [typescript]
            facade: service-class
    `,
    args: ['cafe'],
    status: 0,
    files: ['out.ts'],
    stderr: ['Property `facade` is not expected here.', 'Your config has 1 warning'],
  },
  {
    name: 'warns on an unknown key inside `client.pagination` (config struct rule) but still generates',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [typescript]
            pagination:
              style: cursor
              cursor_param: after
              cursorParam: after
              nextCursor: /page/endCursor
              items: /items
    `,
    args: ['cafe'],
    status: 0,
    files: ['out.ts'],
    stderr: ['Property `cursor_param` is not expected here.', 'Your config has 1 warning'],
  },
  {
    name: 'reads an empty key of the client block as a key that is not set',
    config: outdent`
      client:
        cliOutput:
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            setup:
            generators:
    `,
    args: [],
    status: 0,
    files: ['out.ts'],
  },
  {
    name: 'prints a warning of the description and generates the client',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          decorators:
            info-description-override:
              filePath: ./missing.md
              severity: warn
    `,
    args: [],
    status: 0,
    files: ['out.ts'],
    stderr: ['Failed to read markdown override file'],
  },
  {
    name: 'names the file that it cannot write',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./blocked/client.ts
    `,
    // A file takes the place of the output folder.
    projectFiles: { blocked: '' },
    args: [],
    status: 1,
    stderr: ['Could not write', 'blocked/client.ts'],
  },
  {
    name: 'shares the runtime folder between two apis that generate the same runtime',
    config: outdent`
      apis:
        a:
          root: ./openapi.yaml
          clientOutput: ./a.ts
          client: { generators: [typescript], runtime: module }
        b:
          root: ./openapi.yaml
          clientOutput: ./b.ts
          client: { generators: [typescript], runtime: module }
    `,
    args: [],
    status: 0,
    files: ['a.ts', 'b.ts', 'runtime/factory.ts'],
  },
  {
    name: 'writes no file when a later api fails',
    config: outdent`
      apis:
        a:
          root: ./openapi.yaml
          clientOutput: ./a.ts
          client: { generators: [typescript] }
        b:
          root: ./openapi.yaml
          clientOutput: ./b.ts
          client: { generators: [./no-generator.mjs] }
    `,
    projectFiles: { 'no-generator.mjs': 'export const unrelated = 42;\n' },
    args: [],
    status: 1,
    missingFiles: ['a.ts', 'b.ts'],
    stderr: ['Generating client for a', 'must export a generator'],
  },
];

const rejectedCases: RejectedCase[] = [
  {
    name: 'rejects --output in fan-out mode',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          client:
            generators: [typescript]
    `,
    args: ['--output', './out.ts'],
    output: 'output-without-api',
  },
  {
    name: 'errors when no api has a `client` block and none is named',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
    `,
    args: [],
    output: 'no-api',
  },
  {
    name: 'errors when two apis with different descriptions have the same clientOutput',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./dupe.ts
        menu:
          root: ./menu.yaml
          clientOutput: ./dupe.ts
    `,
    projectFiles: { 'menu.yaml': MENU_WITHOUT_SECURITY },
    args: [],
    missingFiles: ['dupe.ts'],
    output: 'same-client-output',
  },
  {
    name: 'errors when two apis in one folder need different runtime modules',
    config: outdent`
      client:
        runtime: module
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./src/cafe.ts
        menu:
          root: ./menu.yaml
          clientOutput: ./src/menu.ts
    `,
    projectFiles: { 'menu.yaml': MENU_WITHOUT_SECURITY },
    args: [],
    missingFiles: ['src/cafe.ts', 'src/menu.ts'],
    output: 'different-runtime-modules',
  },
  {
    name: 'stops on an error of the description that the ignore file lists',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
    `,
    openapi: MENU_WITH_MISSING_REF,
    projectFiles: {
      '.redocly.lint-ignore.yaml': outdent`
        openapi.yaml:
          bundler:
            - '#/paths/~1menu/get/responses/200/content/application~1json/schema'
      `,
    },
    args: [],
    missingFiles: ['out.ts'],
    output: 'error-in-ignore-file',
  },
  {
    name: 'errors when a clientOutput matches a sibling module of another api, and writes nothing',
    config: outdent`
      apis:
        a:
          root: ./openapi.yaml
          clientOutput: ./a.ts
          client: { generators: [typescript, zod] }
        b:
          root: ./openapi.yaml
          clientOutput: ./a.zod.ts
          client: { generators: [typescript] }
    `,
    args: [],
    missingFiles: ['a.ts', 'a.zod.ts'],
    output: 'output-on-sibling-module',
  },
  {
    name: 'prints where an invalid description is wrong, and writes nothing',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
    `,
    openapi: outdent`
      openapi: 3.1.0
      info:
        title: Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            operationId: listMenuItems
            parameters: none
            responses:
              '200':
                description: OK
    `,
    args: ['cafe'],
    missingFiles: ['out.ts'],
    output: 'invalid-description',
  },
  {
    name: 'prints where a file that the description references is wrong',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
    `,
    openapi: outdent`
      openapi: 3.1.0
      info:
        title: Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            operationId: listMenuItems
            responses:
              '200':
                description: OK
                content:
                  application/json:
                    schema:
                      $ref: ./menu-item.yaml
    `,
    projectFiles: {
      'menu-item.yaml': outdent`
        type: object
        properties:
          name:
            type: string
            minLength: short
      `,
    },
    args: ['cafe'],
    missingFiles: ['out.ts'],
    output: 'invalid-referenced-file',
  },
  {
    name: 'prints a $ref that does not resolve, and writes nothing',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
    `,
    openapi: outdent`
      openapi: 3.1.0
      info:
        title: Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            operationId: listMenuItems
            responses:
              '200':
                $ref: ./responses.yaml#/MenuItems
    `,
    args: ['cafe'],
    missingFiles: ['out.ts'],
    output: 'unresolved-ref',
  },
  {
    // setup is a local module baked into the client.
    name: 'rejects a URL `client.setup` upfront',
    config: outdent`
      apis:
        cafe:
          root: ./openapi.yaml
          clientOutput: ./out.ts
          client:
            generators: [typescript]
            setup: https://cdn.example.com/setup.ts
    `,
    args: ['cafe'],
    output: 'remote-setup',
  },
  // The serverUrl is inlined as the client's default fetch base, so only an absolute http(s)
  // URL or a root-relative path is allowed.
  {
    name: 'rejects the serverUrl api.example.com',
    config: configWithServerUrl('api.example.com'),
    args: ['cafe'],
    output: 'server-url-without-scheme',
  },
  {
    name: 'rejects the serverUrl javascript:alert(1)',
    config: configWithServerUrl('javascript:alert(1)'),
    args: ['cafe'],
    output: 'server-url-javascript',
  },
  {
    name: 'rejects the serverUrl file:///etc/passwd',
    config: configWithServerUrl('file:///etc/passwd'),
    args: ['cafe'],
    output: 'server-url-file',
  },
  {
    name: 'rejects the serverUrl //evil.example.com',
    config: configWithServerUrl('//evil.example.com'),
    args: ['cafe'],
    output: 'server-url-without-protocol',
  },
  {
    name: 'refuses a file of a custom generator outside the output folder',
    config: configWithGenerator('./outside-generator.mjs'),
    projectFiles: {
      'outside-generator.mjs': outdent`
        export default {
          name: 'outside',
          run: () => [{ path: '../outside.ts', content: 'export {};' }],
        };
      `,
    },
    args: [],
    missingFiles: ['outside.ts'],
    output: 'generator-file-outside-output-folder',
  },
  {
    name: 'refuses a custom generator that names the output folder as its file',
    config: configWithGenerator('./folder-generator.mjs'),
    projectFiles: {
      'folder-generator.mjs': outdent`
        export default {
          name: 'folder',
          run: () => [{ path: '.', content: 'export {};' }],
        };
      `,
    },
    args: [],
    output: 'generator-file-is-output-folder',
  },
];

describe('generate-client redocly.yaml config', () => {
  let dir = '';

  beforeEach(() => {
    // The command prints the real path of the project.
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'generate-client-config-')));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  /** Runs the command in a project with the given files. */
  function generate({
    config,
    args,
    openapi = readFileSync(fixture, 'utf-8'),
    projectFiles = {},
  }: Pick<ConfigCase, 'config' | 'args' | 'openapi' | 'projectFiles'>): CommandResult {
    writeFileSync(join(dir, 'redocly.yaml'), config, 'utf-8');
    writeFileSync(join(dir, 'openapi.yaml'), openapi, 'utf-8');
    for (const [file, content] of Object.entries(projectFiles)) {
      writeFileSync(join(dir, file), content, 'utf-8');
    }
    return runCommandResult('node', [cliEntry, 'generate-client', ...args], { testPath: dir });
  }

  // A plain loop keeps the full case name. `it.each` with `$name` cuts it at 40 characters.
  for (const {
    name,
    status,
    stderr = [],
    files = [],
    missingFiles = [],
    contains = [],
    notContains = [],
    ...project
  } of cases) {
    it(name, () => {
      const result = generate(project);
      expect(result.status, result.stderr).toBe(status);

      for (const text of stderr) {
        expect(result.stderr).toContain(text);
      }
      for (const file of files) {
        expect(existsSync(join(dir, file)), `${file} must exist`).toBe(true);
      }
      for (const file of missingFiles) {
        expect(existsSync(join(dir, file)), `${file} must not exist`).toBe(false);
      }
      for (const check of contains) {
        expect(readFileSync(join(dir, check.file), 'utf-8')).toContain(check.text);
      }
      for (const check of notContains) {
        expect(readFileSync(join(dir, check.file), 'utf-8')).not.toContain(check.text);
      }
    });
  }

  for (const { name, output, missingFiles = [], ...project } of rejectedCases) {
    it(name, async () => {
      const result = generate(project);

      const printed = `${result.stdout}\n${result.stderr}\nExit code: ${result.status}`;
      await expect(cleanupOutput(printed).replaceAll(dir, '<project>')).toMatchFileSnapshot(
        join(__dirname, `__snapshots__/${output}.txt`)
      );
      for (const file of missingFiles) {
        expect(existsSync(join(dir, file)), `${file} must not exist`).toBe(false);
      }
    });
  }

  it('prints every problem of a description with more than 100 problems', () => {
    const invalidPaths = Array.from(
      { length: 101 },
      (_, index) => `  /menu/${index}: { get: { parameters: none } }`
    );
    const result = generate({
      config: outdent`
        apis:
          cafe:
            root: ./openapi.yaml
            clientOutput: ./out.ts
      `,
      openapi: ['openapi: 3.1.0', 'info: { title: Cafe, version: 1.0.0 }', 'paths:']
        .concat(invalidPaths)
        .join('\n'),
      args: [],
    });

    expect(result.stderr).toContain('[101] openapi.yaml');
    expect(result.stderr).not.toContain('--max-problems');
    expect(result.status).toBe(1);
  });

  it('stops on a wrong value of redocly.yaml with --lint-config error', () => {
    const result = generate({
      config: outdent`
        apis:
          cafe:
            root: ./openapi.yaml
            clientOutput: ./out.ts
            client:
              serverUrl: 123
      `,
      args: ['--lint-config', 'error'],
    });

    expect(result.stderr).toContain('Your config has 1 error');
    expect(result.status).toBe(2);
    expect(existsSync(join(dir, 'out.ts'))).toBe(false);
  });

  it('resolves the paths of redocly.yaml against its folder (via --config)', () => {
    copyFileSync(fixture, join(dir, 'openapi.yaml'));
    copyFileSync(join(__dirname, 'client-setup/setup.ts'), join(dir, 'setup.ts'));
    copyFileSync(join(__dirname, 'plugin/route-map-plugin.mjs'), join(dir, 'route-map-plugin.mjs'));
    writeFileSync(
      join(dir, 'redocly.yaml'),
      outdent`
        apis:
          cafe:
            root: ./openapi.yaml
            clientOutput: ./out/client.ts
            client:
              generators: [typescript, ./route-map-plugin.mjs]
              setup: ./setup.ts
      `,
      'utf-8'
    );
    // Run from another folder, pointing at the config with --config.
    const res = runCommandResult(
      'node',
      [cliEntry, 'generate-client', '--config', join(dir, 'redocly.yaml')],
      { testPath: __dirname }
    );
    expect(res.status, res.stderr).toBe(0);
    expect(readFileSync(join(dir, 'out/client.ts'), 'utf-8')).toContain(
      'https://baked.example.com'
    );
    expect(existsSync(join(dir, 'out/client.routes.ts'))).toBe(true);
  });
});
