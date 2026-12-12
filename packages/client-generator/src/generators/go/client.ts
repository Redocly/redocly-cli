// The `client` stage: one `<Name>URL` function per declared server.

import {
  type ApiModel,
  identifierFor,
  type ServerModel,
  serverUrlParts,
} from '@redocly/client-generator';
import { exported, type GoPrinter } from '@redocly/client-generator/printers/go';

import { GO, naming } from './naming.ts';

/** The server URL as a Go expression: literals concatenated with declared-variable args. */
function serverUrlExpression(server: ServerModel): string {
  const parts = serverUrlParts(server).map((part) =>
    part.kind === 'literal'
      ? naming.string(part.value)
      : identifierFor(part.name, { style: 'camel', reserved: GO })
  );
  return parts.join(' + ');
}

/** Planned unique `<Name>URL` function names for each declared server. */
export function goServerEntries(model: ApiModel): Array<{ server: ServerModel; name: string }> {
  const servers = model.servers ?? [];
  const usedNames = new Set<string>();
  return servers.map((server, index) => {
    let name = `${exported(server.description ?? `server${index + 1}`)}URL`;
    if (usedNames.has(name)) name = `${name}${index + 1}`;
    usedNames.add(name);
    return { server, name };
  });
}

/** One `<Name>URL` function per declared server; server variables become parameters. */
export function writeGoServers(printer: GoPrinter, model: ApiModel): void {
  const entries = goServerEntries(model);
  if (entries.length === 0) return;
  for (const { server, name } of entries) {
    const params = server.variables.map(
      (variable) => `${identifierFor(variable.name, { style: 'camel', reserved: GO })} string`
    );
    const defaults = server.variables
      .map(
        (variable) =>
          `${identifierFor(variable.name, { style: 'camel', reserved: GO })} default: ${naming.string(variable.default)}`
      )
      .join(', ');
    printer.line(
      `// ${name} returns the ${naming.string(server.description ?? server.url)} base URL${defaults === '' ? '.' : ` (${defaults}).`}`
    );
    printer.block(
      `func ${name}(${params.join(', ')}) string {`,
      () => {
        printer.line(`return ${serverUrlExpression(server)}`);
      },
      '}'
    );
    printer.blank();
  }
}
