import type { CliCommand } from '@redocly/client-generator';
import { createRequestCommands, parseInvocation, runCli } from '@redocly/client-generator/request';
import {
  AbortFlowError,
  bundle,
  createConfig,
  formatProblems,
  getTotals,
  HandledError,
  logger,
  type Document,
  type Oas3_1Definition,
} from '@redocly/openapi-core';
import { readFileSync, writeFileSync } from 'node:fs';

import type { VerifyConfigOptions } from '../../types.js';
import { getFallbackApisOrExit } from '../../utils/miscellaneous.js';
import { parseHeaders } from '../../utils/parse-headers.js';
import type { CommandArgs } from '../../wrapper.js';
import { loadDescription } from '../generate-client/description.js';

export type RequestArgv = {
  api: string;
  /** The operation, its arguments, and the options of the request. */
  operationArgs: string[];
  /** Headers in the `Name: value` format. */
  header?: string[];
} & VerifyConfigOptions;

const HEADER_OPTION = /^(-H|--header)(=|$)/;
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];
const COMMAND_FLAGS = ['--list', '--describe', '--allow-write'];

/** Everything after `request` except the API, the config, and the headers. */
export function getOperationArgs(rawArgs: string[], api: string): string[] {
  const args = rawArgs.slice(rawArgs.indexOf('request') + 1);
  args.splice(args.indexOf(api), 1);
  return args.filter((arg, index) => {
    const previous = args[index - 1];
    const isOption = HEADER_OPTION.test(arg) || arg === '--config' || arg.startsWith('--config=');
    const isValue = previous === '-H' || previous === '--header' || previous === '--config';
    return !isOption && !isValue;
  });
}

export async function handleRequest({
  argv,
  config,
  version,
  collectSpecData,
}: CommandArgs<RequestArgv>): Promise<void> {
  const operationArgs = argv.operationArgs.filter((arg) => !COMMAND_FLAGS.includes(arg));

  if (operationArgs.some((arg) => arg === '--token' || arg.startsWith('--token='))) {
    throw new HandledError('Use -H "Authorization: Bearer <token>" to send a token.');
  }

  const headers = parseHeaders(argv.header);
  const [{ path, alias }] = await getFallbackApisOrExit([argv.api], config);
  const { document, problems } = await loadDescription(
    path,
    alias === undefined ? config : config.forAlias(alias),
    collectSpecData
  );
  const totals = getTotals(problems);
  if (totals.errors > 0) {
    formatProblems(problems, { totals, version });
    throw new HandledError('The API description has errors. Fix them to send requests.');
  }

  const { commands, client, configure } = await createRequestCommands(document);

  if (argv.operationArgs.includes('--list') || operationArgs.length === 0) {
    for (const { name, method, path, summary } of commands) {
      logger.output(JSON.stringify({ operationId: name, method, path, summary }) + '\n');
    }
    return;
  }

  if (argv.operationArgs.includes('--describe')) {
    const command = commands.find(({ name }) => name === operationArgs[0]);
    if (command === undefined) {
      throw new HandledError(`Unknown operation: ${operationArgs[0]}. Use --list to see them all.`);
    }
    const description = await describeOperation(document, command);
    logger.output(JSON.stringify({ usage: getUsage(command), description }, null, 2) + '\n');
    return;
  }

  const invocation = parseInvocation(commands, operationArgs);
  if (
    invocation.kind === 'run' &&
    !READ_METHODS.includes(invocation.command.method) &&
    !invocation.globals.dryRun &&
    !argv.operationArgs.includes('--allow-write')
  ) {
    const { name, method } = invocation.command;
    throw new HandledError(
      `${name} is a ${method} request, which can change data. Add --allow-write to send it, or --dry-run to see it.`
    );
  }

  const isDryRun = invocation.kind === 'run' && invocation.globals.dryRun;
  configure({
    headers: Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [name, isDryRun ? '***' : value])
    ),
  });

  const exitCode = await runCli(
    commands,
    {
      name: `redocly request ${argv.api}`,
      envPrefix: '',
      client,
      configure,
      // The credentials come only from the headers.
      env: {},
      stdin: () => readFileSync(0, 'utf-8'),
      readFile: (filePath) => readFileSync(filePath, 'utf-8'),
      writeFile: (filePath, data) => writeFileSync(filePath, data),
      stdout: (line) => logger.output(line + '\n'),
      stderr: (line) => logger.info(line + '\n'),
    },
    operationArgs
  );
  if (exitCode !== 0) {
    // The engine has already printed the error as JSON.
    throw new AbortFlowError('The request failed.');
  }
}

function getUsage({ name, positionals, flags, body }: CliCommand): string {
  return [
    name,
    ...positionals.map((positional) => `<${positional.name}>`),
    ...flags.map((flag) => {
      const usage = `--${flag.name}${flag.type === 'boolean' ? '' : ` <${flag.type}>`}`;
      return flag.required ? usage : `[${usage}]`;
    }),
    ...(body ? [body.required ? '--json <body>' : '[--json <body>]'] : []),
  ].join(' ');
}

/** The API description with only this operation and the components that it uses. */
async function describeOperation(
  document: Document,
  { path, method }: CliCommand
): Promise<unknown> {
  const { paths, webhooks: _webhooks, ...rest } = document.parsed as Oas3_1Definition;
  // The path item keeps its own `servers` and `parameters`: the operation inherits them.
  const pathItem = Object.fromEntries(
    Object.entries(paths?.[path] ?? {}).filter(
      ([key]) => key === method.toLowerCase() || !HTTP_METHODS.includes(key)
    )
  );
  const { bundle: description } = await bundle({
    doc: { ...document, parsed: { ...rest, paths: { [path]: pathItem } } },
    config: await createConfig({}),
    removeUnusedComponents: true,
  });
  return description.parsed;
}
