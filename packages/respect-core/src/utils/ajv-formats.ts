import type { Ajv2020 } from '@redocly/ajv/dist/2020.js';
import addFormats from 'ajv-formats';

export function addRespectFormats(ajv: Ajv2020): void {
  // ajv-formats is typed for the `ajv` package, not the `@redocly/ajv` fork.
  // `formatMinimum` and the other comparison keywords are not JSON Schema keywords, so they stay off.
  (addFormats as any)(ajv, { keywords: false });
  // The default url format rejects local hosts, which Respect often runs against.
  ajv.addFormat('url', (value: string) => URL.canParse(value) && new URL(value).host !== '');
}
