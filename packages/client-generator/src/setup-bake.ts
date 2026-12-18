import { parse } from '@babel/parser';

import { NotSupportedError } from './errors.js';

const SETUP_IMPORT = '@redocly/client-generator';

function foreignModuleError(moduleName: string): NotSupportedError {
  return new NotSupportedError(
    `A --setup file may only import from "${SETUP_IMPORT}"; found "${moduleName}". ` +
      `Setup code may use web globals and the client contract only (keeps the client zero-dependency).`
  );
}

function parseSetup(source: string) {
  try {
    return parse(source, {
      sourceType: 'module',
      plugins: ['typescript', 'decorators', 'decoratorAutoAccessors'],
      // Without it `export default (a, b)` loses its parentheses.
      createParenthesizedExpressions: true,
    }).program.body;
  } catch (error) {
    throw new NotSupportedError(
      `The --setup file is not valid TypeScript: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Transform a publisher `--setup` module into the neutral **setup expression** the emitter splices
 * into a client as `const __redoclySetup = <expr>` — merged into the client's config via
 * `mergeSetup`. Strips the (package-only) imports, extracts the default
 * export's `defineClientSetup({ config, middleware })` argument, and — when the file declares
 * helpers — wraps them in an IIFE so they are preserved yet scoped (only `__redoclySetup` lands in
 * module scope, avoiding collisions):
 *
 *   (() => { <file helpers…> return <arg>; })()
 *
 * The transform is textual: it keeps the publisher's exact source for each kept node, and uses
 * the parser only to find where the nodes start and end.
 */
export function bakeSetup(source: string): string {
  // The parser sets `start` and `end` on every node it creates.
  const textOf = (node: { start?: number | null; end?: number | null }) =>
    source.slice(node.start!, node.end!);

  const kept: string[] = [];
  let argText: string | undefined;
  // The local name `defineClientSetup` is imported as (it may be aliased:
  // `import { defineClientSetup as setup }`), so the unwrapping below matches the right callee.
  let defineClientSetupLocal = 'defineClientSetup';

  for (const statement of parseSetup(source)) {
    if (statement.type === 'ImportDeclaration') {
      if (statement.source.value !== SETUP_IMPORT) throw foreignModuleError(statement.source.value);
      for (const specifier of statement.specifiers) {
        if (specifier.type !== 'ImportSpecifier') continue;
        const importedName =
          specifier.imported.type === 'Identifier'
            ? specifier.imported.name
            : specifier.imported.value;
        if (importedName === 'defineClientSetup') defineClientSetupLocal = specifier.local.name;
      }
      continue; // drop — the symbols resolve in the baked client's own scope
    }
    if (statement.type === 'ExportDefaultDeclaration') {
      // `defineClientSetup(<arg>)` → `<arg>`; a bare object literal passes through unchanged.
      const exported = statement.declaration;
      const isDefineClientSetupCall =
        exported.type === 'CallExpression' &&
        exported.callee.type === 'Identifier' &&
        exported.callee.name === defineClientSetupLocal &&
        exported.arguments.length === 1;
      argText = textOf(isDefineClientSetupCall ? exported.arguments[0] : exported);
      continue;
    }
    if (statement.type === 'ExportAllDeclaration') throw foreignModuleError(statement.source.value);
    if (statement.type === 'ExportNamedDeclaration') {
      if (statement.source) throw foreignModuleError(statement.source.value);
      // `export` is invalid inside the IIFE the helpers are wrapped in — keep the declaration only.
      // A local `export { … }` list has no declaration: the declarations themselves are kept.
      const declaration = statement.declaration;
      if (declaration?.type === 'ClassDeclaration' && declaration.start === statement.start) {
        // `@decorator export class`: the class starts at its decorators, so `export` is inside
        // it, after the last decorator. A class without decorators starts after `export`.
        const lastDecorator = declaration.decorators!.at(-1)!;
        kept.push(
          textOf({ start: declaration.start, end: lastDecorator.end }) +
            textOf({ start: lastDecorator.end, end: declaration.end }).replace(/^\s*export\b/, '')
        );
      } else if (declaration) {
        kept.push(textOf(declaration));
      }
      continue;
    }
    kept.push(textOf(statement));
  }

  if (argText === undefined) {
    throw new NotSupportedError(
      'A --setup file must `export default defineClientSetup({ config, middleware })` (or a setup object).'
    );
  }

  if (kept.length === 0) return argText;
  return `(() => {\n${kept.join('\n')}\nreturn ${argText};\n})()`;
}
