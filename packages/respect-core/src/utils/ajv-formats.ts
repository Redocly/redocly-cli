import type { Ajv2020 } from '@redocly/ajv/dist/2020.js';
import addFormats, { type FormatsPluginOptions } from 'ajv-formats';

export function addRespectFormats(ajv: Ajv2020, options?: FormatsPluginOptions): void {
  // TypeScript sees the CommonJS default import as a module object.
  (addFormats as any)(ajv, options);
  // The default url format rejects local hosts, which Respect often runs against.
  ajv.addFormat('url', (value: string) => URL.canParse(value) && new URL(value).host !== '');
}
