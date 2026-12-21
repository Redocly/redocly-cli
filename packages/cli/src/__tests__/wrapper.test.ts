import {
  type Config,
  type NormalizedProblem,
  detectSpec,
  makeDocumentFromString,
  Source,
} from '@redocly/openapi-core';
import * as process from 'node:process';

import { loadAndCheckConfig } from '../commands/check-config.js';
import { handleLint } from '../commands/lint.js';
import type * as telemetry from '../utils/telemetry.js';
import { sendTelemetry } from '../utils/telemetry.js';
import { commandWrapper } from '../wrapper.js';

vi.mock('@redocly/openapi-core', async () => {
  const actual = await vi.importActual('@redocly/openapi-core');
  return {
    ...actual,
    detectSpec: vi.fn(),
  };
});
vi.mock('../utils/miscellaneous.js');
vi.mock('../utils/telemetry.js', async (importOriginal) => ({
  ...(await importOriginal<typeof telemetry>()),
  sendTelemetry: vi.fn(),
}));
vi.mock('../commands/lint.js');
vi.mock('../commands/check-config.js');

describe('commandWrapper', () => {
  afterEach(() => {
    process.env.REDOCLY_TELEMETRY = undefined;
  });

  it('should send telemetry if there is "telemetry: on" in the config', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(detectSpec).mockImplementationOnce(() => {
      return 'oas3_1';
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectSpecData }) => {
      collectSpecData?.(makeDocumentFromString('openapi: 3.1.0', 'openapi.yaml'));
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(handleLint).toHaveBeenCalledTimes(1);
    expect(sendTelemetry).toHaveBeenCalledTimes(1);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        config: {
          resolvedConfig: {
            telemetry: 'on',
          },
        },
        argv: {},
        execution_time: expect.any(Number),
        exit_code: 0,
        spec_version: 'oas3_1',
        spec_keyword: 'openapi',
        spec_full_version: '3.1.0',
        respect_x_security_auth_types: [],
        respect_source_description_types: [],
        respect_criterion_object_types: [],
      })
    );
  });

  it('should not collect spec version if the file is not parsed to json (except for graphql)', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectSpecData }) => {
      collectSpecData?.(makeDocumentFromString('some text file', 'some.txt'));
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(handleLint).toHaveBeenCalledTimes(1);
    expect(sendTelemetry).toHaveBeenCalledTimes(1);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        config: {
          resolvedConfig: {
            telemetry: 'on',
          },
        },
        argv: {},
        execution_time: expect.any(Number),
        exit_code: 0,
        spec_version: undefined,
        spec_keyword: undefined,
        spec_full_version: undefined,
        respect_x_security_auth_types: [],
        respect_source_description_types: [],
        respect_criterion_object_types: [],
      })
    );
  });

  it('should collect the spec version of a GraphQL document', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectSpecData }) => {
      collectSpecData?.(makeDocumentFromString('type Query { cafe: String }', 'some.graphql'));
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        spec_version: 'graphql',
        spec_keyword: undefined,
        spec_full_version: undefined,
      })
    );
  });

  it('should collect the spec version of a gRPC description', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectSpecData }) => {
      collectSpecData?.({ source: new Source('cafe.proto', 'syntax = "proto3";') });
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        spec_version: 'grpc',
        spec_keyword: undefined,
        spec_full_version: undefined,
      })
    );
  });

  it('should not keep the spec keyword of a previously linted document', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(detectSpec).mockImplementationOnce(() => {
      return 'oas3_1';
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectSpecData }) => {
      collectSpecData?.(makeDocumentFromString('openapi: 3.1.0', 'openapi.yaml'));
      collectSpecData?.(makeDocumentFromString('type Query { cafe: String }', 'some.graphql'));
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        spec_version: 'graphql',
        spec_keyword: undefined,
        spec_full_version: undefined,
      })
    );
  });

  it('should collect the names of lint rules that reported problems', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'on' } } as Config;
    });
    vi.mocked(handleLint).mockImplementation(async ({ collectResults: collectLintResults }) => {
      collectLintResults?.([
        { ruleId: 'no-unused-components', severity: 'error' },
        { ruleId: 'info-license', severity: 'warn' },
        { ruleId: 'operation-summary', severity: 'warn', ignored: true },
      ] as NormalizedProblem[]);
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(sendTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        lint_rules_with_errors: ['no-unused-components'],
        lint_rules_with_warnings: ['info-license'],
        lint_rules_with_ignored_problems: ['operation-summary'],
      })
    );
  });

  it('should NOT send telemetry if there is "telemetry: off" in the config', async () => {
    vi.mocked(loadAndCheckConfig).mockImplementation(async () => {
      return { resolvedConfig: { telemetry: 'off' } } as Config;
    });
    process.env.REDOCLY_TELEMETRY = 'on';

    const wrappedHandler = commandWrapper(handleLint);
    await wrappedHandler({} as any);
    expect(handleLint).toHaveBeenCalledTimes(1);

    expect(sendTelemetry).toHaveBeenCalledTimes(0);
  });
});
