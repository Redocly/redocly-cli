import { Ajv2020, type Options } from '@redocly/ajv/dist/2020.js';
import AjvDraft4Build, { type Ajv as AjvDraft4 } from '@redocly/ajv/dist/draft4.js';
import addFormats from 'ajv-formats';

import type { UserContext } from '../walk.js';

export type {
  Context as AjvContext,
  ErrorObject as AjvErrorObject,
  JSONSchemaType,
  Options as AjvOptions,
  ValidateFunction as AjvValidateFunction,
} from '@redocly/ajv/dist/2020.js';
export type AjvDialect = '2020' | 'draft4';
export type AjvInstance = Ajv2020 | AjvDraft4;

// The draft-4 build exports its class only as `module.exports`, which TypeScript does not see as a constructor.
const AjvDraft4Constructor = AjvDraft4Build as unknown as typeof AjvDraft4;
// ajv-formats is typed for the `ajv` package, not for the `@redocly/ajv` fork.
const applyFormats = addFormats as unknown as (
  ajv: AjvInstance,
  options: { keywords: boolean }
) => void;

const DEFAULT_OPTIONS: Options = {
  meta: true,
  allErrors: true,
  strictSchema: false,
  inlineRefs: false,
  validateSchema: false,
  discriminator: true,
  allowUnionTypes: true,
  validateFormats: true,
  // Without it, `98.8` fails `multipleOf: 0.1` because of floating point division.
  multipleOfPrecision: 6,
  passContext: true,
  logger: false,
};

// The Schema Object of OpenAPI 2.0 and 3.0 is based on JSON Schema draft 4, and the one of the later versions on draft 2020-12.
export function getAjvDialect(specVersion: UserContext['specVersion']): AjvDialect {
  return specVersion === 'oas2' || specVersion === 'oas3_0' ? 'draft4' : '2020';
}

/**
 * Creates the Ajv instance that checks a value against a Schema Object of an API description.
 * The rules that check examples and the Respect checks of a live response get their instance here,
 * so the same value has the same result in both.
 */
export function createAjv(dialect: AjvDialect, options?: Options): AjvInstance {
  const AjvConstructor = dialect === 'draft4' ? AjvDraft4Constructor : Ajv2020;
  const ajv = new AjvConstructor({ ...DEFAULT_OPTIONS, ...options });

  // `formatMinimum` and the other comparison keywords are not JSON Schema keywords, so they stay off.
  applyFormats(ajv, { keywords: false });
  // The default `url` format rejects local hosts.
  ajv.addFormat('url', (value: string) => URL.canParse(value) && new URL(value).host !== '');

  return ajv;
}
