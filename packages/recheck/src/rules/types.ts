import type { MarkdocPairing } from '../parser/markdoc/pairing.js';
import type { MarkdocSchema } from '../parser/markdoc/schema.js';
import type { TokenTree } from '../parser/types.js';
import type { ScopedSegment } from '../scopes/types.js';
import type {
  Fix,
  NormalizedRule,
  Problem,
  RuleSeverity,
  ValidationError,
} from '../types/index.js';

/** JSON schema of one option. `errorMessage` is the config error for a value that does not match. */
export type OptionSchema = Record<string, unknown> & { errorMessage: string };

/**
 * Checks of the options that the option schemas do not make: a check of two options together,
 * such as `min` above `max`, or a check whose message names one entry of a list.
 * `path` is the config path of the options, for the `path` of each error.
 */
export type ValidateOptions = (options: Record<string, unknown>, path: string) => ValidationError[];

export interface ScopeRuleContext {
  segments: ScopedSegment[]; // all segments matching the rule's scope
  content: string; // full file content
  tree: TokenTree;
  fileMetadata?: { images: Map<string, { path: string; size: number; exists: boolean }> };
}

export interface ScopeRule {
  id: string; // assertion id, e.g. 'swap'
  fixable: boolean;
  /** JSON schema of each option that the assertion accepts. Any other option is a config error. */
  optionSchemas?: Record<string, OptionSchema>;
  /** The options that the config must set. */
  requiredOptions?: string[];
  /** Text to add to the config error for an unknown option. */
  unknownOptionHint?: string;
  validateOptions?: ValidateOptions;
  execute(rule: NormalizedRule, file: string, ctx: ScopeRuleContext): Promise<Problem[]>;
  fix?(rule: NormalizedRule, file: string, ctx: ScopeRuleContext): Promise<Fix[]>;
}

export interface TokenRuleOnErrorInfo {
  line: number;
  column?: number;
  detail?: string;
  context?: string;
  fixInfo?: Omit<Fix, 'file' | 'ruleName'>;
  /**
   * Overrides the rule's severity for this report. Used by `markdoc-attributes` for unknown
   * attributes, which are only warnings. `'off'` is not allowed.
   */
  severity?: Exclude<RuleSeverity, 'off'>;
}

export interface TokenRuleContext {
  tree: TokenTree;
  lines: string[];
  /** Path of the file under check, for rules that resolve relative link targets. */
  filePath: string;
  config: Record<string, unknown>;
  onError(info: TokenRuleOnErrorInfo): void;
  /**
   * Markdoc schema and pairing for the file. Absent when markdoc parsing is off.
   * `schema` is `null` when no schema is configured.
   */
  markdoc?: {
    schema: MarkdocSchema | null;
    /** Tag names the schema declares self-closing. Empty when there is no schema. */
    selfClosingTags: ReadonlySet<string>;
    pairing: MarkdocPairing;
  };
}

export interface TokenRule {
  name: string; // canonical name, e.g. 'heading-increment'
  aliases?: string[];
  tags: string[];
  fixable: boolean;
  defaults: Record<string, unknown>;
  /**
   * JSON schemas of the options whose check the default value does not give: an option with
   * the default `undefined`, an option that accepts two types, a list with a rule for its items,
   * or an option with a config error of its own.
   */
  optionSchemas?: Record<string, OptionSchema>;
  validateOptions?: ValidateOptions;
  check(ctx: TokenRuleContext): void;
}
