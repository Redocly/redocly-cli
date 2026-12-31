// Runs the operations of an API description without generated files: the same command table,
// client runtime, and cli engine that a generated CLI embeds, wired in memory.

import { detectSpec, type Document } from '@redocly/openapi-core';

import type { CliCommand } from './cli-contract.js';
import { commandData } from './generators/cli/render.js';
import { descriptorValue } from './generators/typescript/descriptor.js';
import { createClient } from './generators/typescript/runtime/index.js';
import type { ClientConfig } from './generators/typescript/runtime/types.js';
import { allOperations, buildApiModel } from './intermediate-representation/index.js';
import { normalizeSwagger2 } from './normalize-swagger2.js';
import { resolveModelPagination } from './pagination.js';

export { parseInvocation, runCli } from './generators/cli/runtime/cli.js';

export type RequestCommands = {
  commands: CliCommand[];
  /** One method per command, under the name of the command. */
  client: Record<string, unknown>;
  configure: (config: ClientConfig) => void;
};

/** Expects a bundled description that has passed the `struct` rule. */
export async function createRequestCommands(document: Document): Promise<RequestCommands> {
  const model = await buildApiModel(
    detectSpec(document.parsed) === 'oas2'
      ? { ...document, parsed: normalizeSwagger2(document.parsed) }
      : document
  );
  const pagination = resolveModelPagination(model, undefined);
  const operations = allOperations(model.services);
  // The client has its own members, such as `auth`, that would replace an operation of that name.
  const methodName = (operationName: string) => `operation:${operationName}`;

  const client = createClient(
    Object.fromEntries(
      operations.map((operation) => [
        methodName(operation.name),
        descriptorValue(operation, model.securitySchemes, 'string', pagination, model.schemas),
      ])
    ),
    { serverUrl: model.serverUrl, clientHeader: 'redocly-cli-request' }
  );
  const methods = client as unknown as Record<string, unknown>;

  return {
    commands: commandData(model, { pagination }),
    client: Object.fromEntries(operations.map(({ name }) => [name, methods[methodName(name)]])),
    configure: client.configure,
  };
}
