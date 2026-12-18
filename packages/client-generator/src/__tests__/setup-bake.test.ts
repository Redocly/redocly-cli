import { outdent } from 'outdent';

import { bakeSetup } from '../setup-bake.js';

const FILE = outdent`
  import { defineClientSetup, type RequestContext } from '@redocly/client-generator';
  export default defineClientSetup({
    config: { serverUrl: 'https://api.acme.com', retry: { retries: 3 } },
    middleware: [{ onRequest: (ctx: RequestContext) => { ctx.headers['X-Acme'] = '1'; } }],
  });
`;

describe('bakeSetup', () => {
  it('returns the setup expression with the package import stripped', () => {
    const out = bakeSetup(FILE);
    expect(out).not.toContain("from '@redocly/client-generator'");
    expect(out).not.toContain('defineClientSetup');
    expect(out).toContain("serverUrl: 'https://api.acme.com'");
    expect(out).toContain("ctx.headers['X-Acme'] = '1'");
    // A neutral expression only — applying it (mergeSetup) is the emitter's job.
    expect(out).not.toContain('configure(');
    expect(out).not.toContain('use(');
  });

  it('rejects a setup file importing anything but @redocly/client-generator', () => {
    expect(() => bakeSetup(`import x from 'axios';\nexport default x;`)).toThrow(
      /may only import from "@redocly\/client-generator"/
    );
  });

  it('keeps a helper class with decorators', () => {
    const out = bakeSetup(
      `function log(value: unknown) { return value; }
       @log export class Counter { @log accessor count = 0; }
       export default { config: { headers: { 'X-Count': String(new Counter().count) } } };`
    );
    expect(out).toContain('@log class Counter { @log accessor count = 0; }');
  });

  it('rejects a setup file that is not valid TypeScript', () => {
    expect(() => bakeSetup(`export default {`)).toThrow(/not valid TypeScript: .*\(1:16\)/);
  });

  it('errors when there is no default export', () => {
    expect(() => bakeSetup(`const x = 1;`)).toThrow(/export default/);
  });

  it('accepts a bare default-exported object (no defineClientSetup wrapper)', () => {
    const out = bakeSetup(`export default { config: { serverUrl: 'https://x' } };`);
    expect(out).toBe("{ config: { serverUrl: 'https://x' } }");
  });

  it('unwraps a renamed (aliased) defineClientSetup import', () => {
    const out = bakeSetup(outdent`
      import { defineClientSetup as setup } from '@redocly/client-generator';
      export default setup({ config: { serverUrl: 'https://x' } });
    `);
    // The alias is unwrapped to the bare argument — no dangling call to the dropped import.
    expect(out).toBe("{ config: { serverUrl: 'https://x' } }");
    expect(out).not.toContain('setup(');
  });

  it('strips the export modifier from exported helpers — export is invalid inside the IIFE', () => {
    const out = bakeSetup(outdent`
      import { defineClientSetup } from '@redocly/client-generator';
      export const VERSION = '9.9';
      export function stamp() { return VERSION; }
      export default defineClientSetup({ config: { headers: { 'X-V': stamp() } } });
    `);
    expect(out).not.toContain('export');
    expect(out).toContain("const VERSION = '9.9'");
    expect(out).toContain('function stamp()');
  });

  it('drops a local re-export list and rejects one referencing another module', () => {
    const out = bakeSetup(outdent`
      const helper = 1;
      export { helper };
      export default { config: { serverUrl: 'https://x' } };
    `);
    expect(out).not.toContain('export');
    expect(out).toContain('const helper = 1');
    expect(() => bakeSetup(`export { x } from './other';\nexport default { config: {} };`)).toThrow(
      /may only import from "@redocly\/client-generator"/
    );
  });

  it('wraps file-level helper declarations in an IIFE so they are preserved and scoped', () => {
    const out = bakeSetup(outdent`
      import { defineClientSetup } from '@redocly/client-generator';
      const VERSION = '9.9';
      export default defineClientSetup({ config: { headers: { 'X-V': VERSION } } });
    `);
    expect(out.startsWith('(() => {')).toBe(true);
    expect(out).toContain("const VERSION = '9.9'");
    expect(out).toContain("'X-V': VERSION");
    expect(out).toContain('return ');
  });
});
