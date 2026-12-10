import Ajv from '@redocly/ajv';
import addFormats from 'ajv-formats';
import * as yaml from 'js-yaml';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

import {
  resolveMarkdocConfig,
  type MarkdocSchema,
  type MarkdocTagSchema,
  type MarkdocUserConfig,
  type ResolvedExtend,
} from '../parser/markdoc/schema.js';
import { resolveAssertion } from '../rules/registry.js';
import { resolveDictionaryPaths } from '../rules/scope/spelling.js';
import type { ScopeRule, TokenRule } from '../rules/types.js';
import { tokenizeSelector, wholeDocumentKeywordProblems } from '../scopes/selector.js';
import { validateScopeSelector } from '../scopes/vocabulary.js';
import type { RecheckRules, NormalizedRule, ValidationError, BaseRule } from '../types/index.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { RECHECK_CONFIG_SCHEMA, MARKDOC_TAG_SCHEMA, RULE_OVERRIDE_SCHEMA } from './schema.js';

// mismatching AJV typing due to fork
const AjvConstructor = Ajv as any;

const ajv = new AjvConstructor({
  useDefaults: true,
  allErrors: true,
});
(addFormats as any)(ajv); // mismatching AJV typing due to fork
ajv.addSchema(RECHECK_CONFIG_SCHEMA, 'recheck-config');
// Compiled once, to check the tags read from `markdoc.extend.tagsFile`.
const validateMarkdocTagShape = ajv.compile(MARKDOC_TAG_SCHEMA);
const validateRuleOverrideShape = ajv.compile(RULE_OVERRIDE_SCHEMA);

// Checks one option value against its schema. The strict number mode is off, because `.inf`
// is a valid number for a bound such as `max`.
const optionAjv = new AjvConstructor({ strictNumbers: false });
// The option schemas of the rules carry their config error in this keyword.
optionAjv.addKeyword('errorMessage');

function toValidationError(error: any): ValidationError {
  // AJV does not name the unknown key in its message, so add it.
  const extra =
    error.keyword === 'additionalProperties' && error.params?.additionalProperty
      ? ` (unknown property "${error.params.additionalProperty}")`
      : '';
  return {
    message: `${error.message}${extra}`,
    path: error.instancePath,
  };
}

/**
 * Validates configuration structure using JSON Schema
 */
function validateStructure(config: any): ValidationError[] {
  const validate = ajv.getSchema('recheck-config');
  if (!validate) {
    throw new Error('Schema not loaded');
  }

  const valid = validate(config) as boolean;

  if (!valid && validate.errors) {
    return validate.errors.map(toValidationError);
  }

  return [];
}

/**
 * Validates the fields of one `apiDescriptions.rules` override using JSON Schema
 */
export function validateRuleOverride(override: Record<string, unknown>): ValidationError[] {
  // AJV writes the schema defaults into the object that it checks, so it checks a copy.
  const valid = validateRuleOverrideShape(structuredClone(override)) as boolean;

  if (!valid && validateRuleOverrideShape.errors) {
    return validateRuleOverrideShape.errors.map(toValidationError);
  }

  return [];
}

/**
 * Validates the `assertions` of a rule: each id is a registered assertion, and its options
 * match what that assertion accepts. `name` is the config path of the rule.
 */
export function validateAssertions(
  assertions: unknown,
  name: string,
  errors: ValidationError[]
): void {
  if (!isPlainObject(assertions)) {
    errors.push({
      message: 'Assertions must be an object',
      path: `${name}.assertions`,
    });
    return;
  }

  for (const [assertionId, options] of Object.entries(assertions)) {
    const path = `${name}.assertions.${assertionId}`;

    let resolved;
    try {
      // Same lookup the runner uses, so every registered rule is known here.
      resolved = resolveAssertion(assertionId);
    } catch {
      errors.push({ message: `Unknown assertion type "${assertionId}"`, path });
      continue;
    }

    if (!isPlainObject(options)) {
      errors.push({ message: `The ${assertionId} assertion options must be an object`, path });
      continue;
    }

    if (resolved.kind === 'token') {
      validateTokenRuleOptions(options, path, assertionId, resolved.rule, errors);
    } else {
      validateScopeRuleOptions(options, path, resolved.rule, errors);
    }

    if (resolved.rule.validateOptions) {
      for (const error of resolved.rule.validateOptions(options, path)) {
        errors.push(error);
      }
    }
  }
}

/** Checks the options of a scope rule against its option schemas. */
function validateScopeRuleOptions(
  options: Record<string, unknown>,
  path: string,
  scopeRule: ScopeRule,
  errors: ValidationError[]
): void {
  const optionSchemas = scopeRule.optionSchemas ?? {};

  for (const key of Object.keys(options)) {
    if (!Object.hasOwn(optionSchemas, key)) {
      errors.push({
        message: `Unknown ${scopeRule.id} option "${key}"${scopeRule.unknownOptionHint ?? ''}`,
        path: `${path}.${key}`,
      });
    }
  }

  const requiredOptions = scopeRule.requiredOptions ?? [];
  for (const [key, optionSchema] of Object.entries(optionSchemas)) {
    const value = options[key];
    let isValid: boolean;
    if (value === undefined) {
      isValid = !requiredOptions.includes(key);
    } else {
      isValid = optionAjv.validate(optionSchema, value);
    }
    if (!isValid) {
      errors.push({ message: optionSchema.errorMessage, path: `${path}.${key}` });
    }
  }
}

// A misspelled option on a token rule would otherwise be silently ignored.
// The rule's `defaults` list every option it accepts, and the type of each default value is
// the type of the option, unless the rule has a schema for the option.
function validateTokenRuleOptions(
  options: Record<string, unknown>,
  path: string,
  id: string,
  tokenRule: TokenRule,
  errors: ValidationError[]
): void {
  const allowed = new Set(Object.keys(tokenRule.defaults));
  for (const [key, value] of Object.entries(options)) {
    if (!allowed.has(key)) {
      errors.push({
        message: `Unknown option "${key}" for assertion "${id}" (accepted: ${[...allowed].sort().join(', ')})`,
        path: `${path}.${key}`,
      });
      continue;
    }
    // An option without a value, such as `frontMatterTitle:`, has no type to check.
    if (value === undefined || value === null) continue;

    const optionSchema = tokenRule.optionSchemas?.[key];
    if (optionSchema) {
      if (!optionAjv.validate(optionSchema, value)) {
        errors.push({ message: optionSchema.errorMessage, path: `${path}.${key}` });
      }
      continue;
    }

    const expectedType = getJsonType(tokenRule.defaults[key]);
    if (expectedType !== undefined && getJsonType(value) !== expectedType) {
      errors.push({
        message: `Option "${key}" for assertion "${id}" must be ${TYPE_DESCRIPTIONS[expectedType]}`,
        path: `${path}.${key}`,
      });
    }
  }
}

const TYPE_DESCRIPTIONS = {
  array: 'an array',
  boolean: 'a boolean',
  number: 'a number',
  string: 'a string',
};

/** Returns the JSON type of an option value, or `undefined` for a type that has no check. */
function getJsonType(value: unknown): keyof typeof TYPE_DESCRIPTIONS | undefined {
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  return undefined;
}

/**
 * Checks that the optional `nspell` and `dictionary-en` packages are installed when `spelling`
 * is used, and that a custom `dictionary` points to readable `.aff` and `.dic` files.
 */
async function checkSpellingPeerDependencies(rules: NormalizedRule[]): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  const reportedMessages = new Set<string>();
  const reportedDictionaryPaths = new Set<string>();

  for (const rule of rules) {
    const spellingConfig = rule.assertions?.['spelling'];
    if (!isPlainObject(spellingConfig)) continue;

    const dictionaryPath = (spellingConfig as { dictionary?: unknown }).dictionary;
    const hasCustomDictionary = typeof dictionaryPath === 'string' && dictionaryPath.length > 0;

    let missingPeer = false;
    try {
      await import('nspell');
    } catch {
      missingPeer = true;
    }

    // A custom dictionary does not use `dictionary-en`.
    if (!hasCustomDictionary) {
      try {
        await import('dictionary-en');
      } catch {
        missingPeer = true;
      }
    }

    if (missingPeer) {
      const installCommand = hasCustomDictionary ? 'npm i nspell' : 'npm i nspell dictionary-en';
      const peerNames = hasCustomDictionary ? '"nspell"' : '"nspell" and "dictionary-en"';
      const message =
        `The spelling assertion requires the optional peer dependenc${hasCustomDictionary ? 'y' : 'ies'} ` +
        `${peerNames} — run \`${installCommand}\` to enable it.`;
      // Report each message once, at the first rule that needs it.
      if (!reportedMessages.has(message)) {
        reportedMessages.add(message);
        errors.push({ message, path: `${rule.name}.assertions.spelling` });
      }
    }

    // Even with `nspell` installed, a custom dictionary may point to missing files.
    // Report each path once.
    if (hasCustomDictionary && !reportedDictionaryPaths.has(dictionaryPath)) {
      reportedDictionaryPaths.add(dictionaryPath);
      const { aff, dic } = resolveDictionaryPaths(dictionaryPath);
      const unreadable: string[] = [];
      for (const filePath of [aff, dic]) {
        try {
          await fs.access(filePath, fs.constants.R_OK);
        } catch {
          unreadable.push(filePath);
        }
      }
      if (unreadable.length > 0) {
        errors.push({
          message:
            `Spelling dictionary file${unreadable.length > 1 ? 's' : ''} ` +
            `not found or not readable: ${unreadable.join(', ')}`,
          path: `${rule.name}.assertions.spelling.dictionary`,
        });
      }
    }
  }

  return errors;
}

/**
 * Warns when a rule that needs Markdoc parsing is on while `markdoc` is off, because
 * such a rule cannot report then. Goes to `warn`, so `isValid` stays `true`.
 */
function warnMarkdocRulesWithoutParsing(
  config: unknown,
  markdocEnabled: boolean,
  warnOnce: (message: string) => void
): void {
  if (markdocEnabled || !isPlainObject(config)) return;
  const names = Object.entries(config)
    .filter(
      ([, rule]) =>
        isPlainObject(rule) &&
        rule.severity !== 'off' &&
        isPlainObject(rule.assertions) &&
        Object.keys(rule.assertions).some((id) => id.startsWith('markdoc-'))
    )
    .map(([name]) => name);
  if (names.length === 0) return;
  warnOnce(
    `recheck: ${names.join(', ')} need Markdoc parsing, but "markdoc" parsing is off, so they ` +
      'can never fire; set "markdoc: true" (or an object form) to enable them.'
  );
}

/**
 * Reads and checks `markdoc.extend.tagsFile`, relative to `configDir`. Returns the tags and any
 * errors. Does not touch the file system when there is no `tagsFile`.
 */
async function loadMarkdocTagsFile(
  raw: boolean | MarkdocUserConfig | undefined,
  configDir: string
): Promise<{ fileTags?: Record<string, MarkdocTagSchema>; errors: ValidationError[] }> {
  const tagsFile = isPlainObject<MarkdocUserConfig>(raw) ? raw.extend?.tagsFile : undefined;
  if (!tagsFile) return { errors: [] };

  const resolvedPath = path.resolve(configDir, tagsFile);
  const errors: ValidationError[] = [];

  let content: string;
  try {
    content = await fs.readFile(resolvedPath, 'utf8');
  } catch (error) {
    errors.push({
      path: '/markdoc/extend/tagsFile',
      message: `could not read "${resolvedPath}": ${error instanceof Error ? error.message : String(error)}`,
    });
    return { errors };
  }

  let parsed: unknown;
  try {
    parsed = yaml.load(content);
  } catch (error) {
    errors.push({
      path: '/markdoc/extend/tagsFile',
      message: `could not parse "${resolvedPath}" as YAML: ${error instanceof Error ? error.message : String(error)}`,
    });
    return { errors };
  }

  if (!isPlainObject(parsed)) {
    errors.push({
      path: '/markdoc/extend/tagsFile',
      message: `"${resolvedPath}" must be a YAML map of tag name to tag schema, got ${
        parsed === null ? 'null' : Array.isArray(parsed) ? 'an array' : typeof parsed
      }`,
    });
    return { errors };
  }

  const fileTags: Record<string, MarkdocTagSchema> = {};
  for (const [tagName, tagValue] of Object.entries(parsed)) {
    if (!validateMarkdocTagShape(tagValue)) {
      const detail = ajv.errorsText(validateMarkdocTagShape.errors, { separator: '; ' });
      errors.push({
        path: `/markdoc/extend/tagsFile/${tagName}`,
        message: `"${resolvedPath}" tag "${tagName}" is invalid: ${detail}`,
      });
      continue;
    }
    fileTags[tagName] = tagValue as MarkdocTagSchema;
  }

  // One bad tag invalidates the whole file.
  if (errors.length > 0) return { errors };
  return { fileTags, errors: [] };
}

/**
 * Warns about a `pattern` token that starts with `^#` in a scope other than `raw` or `all`.
 * Those scopes pass only the text without markup, so the token can never match.
 */
function warnStalePatternPrefix(
  rule: BaseRule,
  name: string,
  warnOnce: (message: string) => void
): void {
  const patternConfig = rule.assertions?.['pattern'] as { tokens?: unknown } | undefined;
  if (!patternConfig || !Array.isArray(patternConfig.tokens)) return;

  const scopeEntries =
    rule.scope === undefined ? [] : Array.isArray(rule.scope) ? rule.scope : [rule.scope];
  // A scope entry can join terms with `&`, so check every term.
  const scopeTerms = scopeEntries.flatMap((entry) =>
    typeof entry === 'string' ? tokenizeSelector(entry).map(({ term }) => term) : []
  );
  const hasRawOrAllScope =
    scopeEntries.length === 0 || scopeTerms.some((term) => term === 'raw' || term === 'all');
  if (hasRawOrAllScope) return;

  for (const token of patternConfig.tokens) {
    if (typeof token === 'string' && token.startsWith('^#')) {
      const scopeDisplay = Array.isArray(rule.scope) ? rule.scope.join(', ') : String(rule.scope);
      warnOnce(
        `recheck: Rule "${name}": pattern "${token}" starts with '^#' but scope "${scopeDisplay}" matches semantic text without markup — drop the '#' prefix or use scope: raw`
      );
    }
  }
}

/**
 * Forces `scope: summary` on rules with a `metric` assertion, because readability is scored over
 * the whole document's prose. Warns if the user set another scope.
 * `hasExplicitScope` is needed because AJV adds `scope: all` to rules without one.
 */
function normalizeMetricScope(
  rule: BaseRule,
  name: string,
  hasExplicitScope: boolean,
  warnOnce: (message: string) => void
): string | string[] | undefined {
  if (!isPlainObject(rule.assertions) || !('metric' in rule.assertions)) {
    return rule.scope;
  }
  if (hasExplicitScope) {
    const entries = Array.isArray(rule.scope) ? rule.scope : [rule.scope];
    const isSummary =
      entries.length === 1 && (entries[0] === 'summary' || entries[0] === 'default');
    if (!isSummary) {
      const scopeDisplay = Array.isArray(rule.scope) ? rule.scope.join(', ') : String(rule.scope);
      warnOnce(
        `recheck: Rule "${name}": metric is always summary-scoped; ignoring configured scope "${scopeDisplay}"`
      );
    }
  }
  return 'summary';
}

/** Checks each term of a rule's `scope` against the scope vocabulary and selector syntax. */
function validateScope(rule: BaseRule, name: string, errors: ValidationError[]): void {
  if (rule.scope === undefined) return;
  const entries = Array.isArray(rule.scope) ? rule.scope : [rule.scope];
  for (const entry of entries) {
    if (typeof entry !== 'string') continue; // caught by schema
    for (const problem of validateScopeSelector(entry)) {
      errors.push({
        message: `Invalid scope — ${problem}`,
        path: `${name}.scope`,
      });
    }
    // `all` or `raw` inside a compound or negated selector never matches or matches everything.
    for (const problem of wholeDocumentKeywordProblems(entry)) {
      errors.push({
        message: `Invalid scope — ${problem}`,
        path: `${name}.scope`,
      });
    }
  }

  // `all` and `raw` cover the whole document, so they cannot be mixed with other scopes.
  if (entries.length > 1) {
    for (const entry of entries) {
      if (typeof entry !== 'string') continue; // caught by schema
      const term = entry.trim();
      if (term === 'all' || term === 'raw') {
        errors.push({
          message:
            `Scope "${term}" covers the whole document and cannot be ` +
            `combined with other scopes — use \`scope: ${term}\` alone`,
          path: `${name}.scope`,
        });
      }
    }
  }
}

/**
 * The most `%s` placeholders a message may have. `metric` fills four and `length` three. Other
 * assertions fill two. A rule gets the highest cap of its assertions.
 */
const MESSAGE_PLACEHOLDER_CAPS: Record<string, number> = {
  metric: 4,
  length: 3,
};
const DEFAULT_MESSAGE_PLACEHOLDER_CAP = 2;

function messagePlaceholderCap(rule: BaseRule): number {
  const assertions = rule.assertions;
  const assertionIds = isPlainObject(assertions) ? Object.keys(assertions) : [];
  return assertionIds.reduce(
    (cap, id) => Math.max(cap, MESSAGE_PLACEHOLDER_CAPS[id] ?? DEFAULT_MESSAGE_PLACEHOLDER_CAP),
    DEFAULT_MESSAGE_PLACEHOLDER_CAP
  );
}

function validateSemantics(
  config: RecheckRules,
  warn: (message: string) => void,
  rulesWithExplicitScope: ReadonlySet<string> = new Set()
): {
  errors: ValidationError[];
  rules: NormalizedRule[];
} {
  const errors: ValidationError[] = [];
  const rules: NormalizedRule[] = [];

  // Each distinct warning is shown once.
  const warnedMessages = new Set<string>();
  const warnOnce = (message: string) => {
    if (warnedMessages.has(message)) return;
    warnedMessages.add(message);
    warn(message);
  };

  for (const [key, rule] of Object.entries(config)) {
    try {
      const name = key;
      const shortName = key.replace(/^recheck\//, '');

      // `message` is required by the schema, so `?? ''` only satisfies the type.
      const placeholderCount = ((rule.message ?? '').match(/%s/g) || []).length;
      const placeholderCap = messagePlaceholderCap(rule);
      if (placeholderCount > placeholderCap) {
        errors.push({
          message: `Message can have at most ${placeholderCap} %s placeholders, found ${placeholderCount}`,
          path: `${name}.message`,
        });
      }

      validateAssertions(rule.assertions, name, errors);

      validateScope(rule, name, errors);

      warnStalePatternPrefix(rule, name, warnOnce);

      const normalizedRule: NormalizedRule = {
        ...rule,
        scope: normalizeMetricScope(rule, name, rulesWithExplicitScope.has(name), warnOnce),
        name,
        shortName,
      };

      rules.push(normalizedRule);
    } catch (error) {
      errors.push({
        message: error instanceof Error ? error.message : String(error),
        path: key,
      });
    }
  }

  return { errors, rules };
}

// A token rule's message comes from its defaults; a scope rule must name one.
function fillDefaultMessages(
  rules: Record<string, Partial<BaseRule>>
): Record<string, Partial<BaseRule>> {
  const filled = { ...rules };
  for (const [key, entry] of Object.entries(rules)) {
    if (!isPlainObject(entry) || entry.message !== undefined) continue;
    if (!isPlainObject(entry.assertions)) continue;
    const message = Object.keys(entry.assertions)
      .map(tokenDefaultMessage)
      .find((candidate) => candidate !== undefined);
    if (message !== undefined) filled[key] = { ...entry, message };
  }
  return filled;
}

function tokenDefaultMessage(assertionId: string): string | undefined {
  try {
    const resolved = resolveAssertion(assertionId);
    const message = resolved.kind === 'token' ? resolved.rule.defaults.message : undefined;
    return typeof message === 'string' ? message : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Validates a config. `options.configDir` (default `process.cwd()`) is where a relative
 * `markdoc.extend.tagsFile` resolves from.
 */
export async function validate(
  config: any,
  options?: { configDir?: string; warn?: (message: string) => void }
): Promise<{
  isValid: boolean;
  errors: ValidationError[];
  rules: NormalizedRule[];
  // `enabled` is true for `markdoc: true` or an object with a `schema` (including `schema: false`).
  // `schema` is null when there is none.
  markdoc: { enabled: boolean; schema: MarkdocSchema | null };
}> {
  const warn = options?.warn ?? (() => {});

  // Validation writes defaults into the rules, and core passes preset rules through by
  // reference, so work on a copy.
  const resolvedConfig = isPlainObject(config)
    ? fillDefaultMessages(structuredClone(config) as Record<string, Partial<BaseRule>>)
    : config;

  // Remember which rules set `scope` themselves, because AJV fills in `scope: 'all'` on the rest.
  const rulesWithExplicitScope = new Set(
    isPlainObject(resolvedConfig)
      ? Object.entries(resolvedConfig)
          .filter(
            ([key, rule]) =>
              key !== 'markdoc' && key !== 'excludes' && isPlainObject(rule) && 'scope' in rule
          )
          .map(([key]) => key)
      : []
  );

  const structureErrors = validateStructure(resolvedConfig);
  // `markdoc` is a setting, not a rule. Read it here and remove it before the rules are checked.
  const rawMarkdoc = (resolvedConfig as { markdoc?: unknown } | null | undefined)?.markdoc as
    | boolean
    | MarkdocUserConfig
    | undefined;
  let { enabled: markdocEnabled, schema: markdocSchema } = resolveMarkdocConfig(rawMarkdoc);
  // Runs before the early return below, so the warning is not skipped.
  warnMarkdocRulesWithoutParsing(resolvedConfig, markdocEnabled, warn);
  if (structureErrors.length > 0) {
    return {
      isValid: false,
      errors: structureErrors,
      rules: [],
      markdoc: { enabled: markdocEnabled, schema: markdocSchema },
    };
  }

  // The shape is valid by now, so it is safe to read `tagsFile`.
  const { fileTags, errors: tagsFileErrors } = await loadMarkdocTagsFile(
    rawMarkdoc,
    options?.configDir ?? process.cwd()
  );
  if (tagsFileErrors.length > 0) {
    // A broken tags file leaves no schema to check tags against, so turn markdoc off.
    markdocEnabled = false;
    markdocSchema = null;
  } else if (fileTags) {
    const resolvedExtend: ResolvedExtend = {
      fileTags,
      tags: isPlainObject<MarkdocUserConfig>(rawMarkdoc) ? rawMarkdoc.extend?.tags : undefined,
    };
    ({ enabled: markdocEnabled, schema: markdocSchema } = resolveMarkdocConfig(
      rawMarkdoc,
      resolvedExtend
    ));
  }

  // Then check the rules. `markdoc` is removed first because it is not a rule.
  const {
    markdoc: _markdoc,
    excludes: globalExcludes,
    ...rulesOnlyConfig
  } = resolvedConfig as RecheckRules & {
    markdoc?: boolean | MarkdocUserConfig;
    excludes?: string[];
  };
  const { errors: semanticErrors, rules: validatedRules } = validateSemantics(
    rulesOnlyConfig as RecheckRules,
    warn,
    rulesWithExplicitScope
  );
  // Added before each rule's own list, so a rule keeps the paths it already excludes.
  const rules = globalExcludes?.length
    ? validatedRules.map((rule) => ({
        ...rule,
        excludes: [...globalExcludes, ...(rule.excludes ?? [])],
      }))
    : validatedRules;

  const peerErrors = await checkSpellingPeerDependencies(rules);

  const errors = [...semanticErrors, ...peerErrors, ...tagsFileErrors];
  return {
    isValid: errors.length === 0,
    errors,
    rules,
    markdoc: { enabled: markdocEnabled, schema: markdocSchema },
  };
}
