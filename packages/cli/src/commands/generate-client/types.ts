import type {
  GeneratedFile,
  GenerateClientOptions,
  GenerateClientResult,
} from '@redocly/client-generator';
import type { Config } from '@redocly/openapi-core';

export type GenerateClientCommandArgv = {
  api?: string;
  output?: string;
  'server-url'?: GenerateClientOptions['serverUrl'];
  'output-mode'?: GenerateClientOptions['outputMode'];
  runtime?: GenerateClientOptions['runtime'];
  'import-ext'?: GenerateClientOptions['importExt'];
  'go-package'?: GenerateClientOptions['goPackage'];
  'args-style'?: GenerateClientOptions['argsStyle'];
  'error-mode'?: GenerateClientOptions['errorMode'];
  'date-type'?: GenerateClientOptions['dateType'];
  'mock-data'?: GenerateClientOptions['mockData'];
  'mock-seed'?: GenerateClientOptions['mockSeed'];
  docs?: GenerateClientOptions['docs'];
  generator?: string[];
  setup?: string;
  report?: string;
};

/**
 * The options of one API: the options of the generator, with the path of the setup module in
 * place of its text. A `client` block of redocly.yaml sets them, and a flag overrides the key
 * that it is named after.
 */
export type ClientConfig = Omit<
  GenerateClientOptions,
  'api' | 'config' | 'collectSpecData' | 'outputFileName' | 'setupSource' | 'customGenerators'
> & {
  setup?: string;
};

/** One API of the run: where its description is, where its client goes, and with which options. */
export type ClientTarget = {
  /** The name of the API in redocly.yaml, or the file name of its description. */
  name: string;
  /** The path or the URL of the description. */
  api: string;
  /** The configuration of the API. Its preprocessors and decorators apply to the description. */
  config: Config;
  /** The absolute path of the entry file. */
  outputPath: string;
  options: ClientConfig;
};

/** A target with what the generator made for it. Nothing is written yet. */
export type GeneratedClient = ClientTarget &
  Pick<GenerateClientResult, 'findings' | 'operations'> & {
    /** The generated files, with absolute paths. */
    files: GeneratedFile[];
  };
