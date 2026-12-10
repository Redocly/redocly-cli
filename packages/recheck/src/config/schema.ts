import {
  recheckConfigSchema,
  recheckMarkdocAttributeSchema,
  recheckMarkdocObjectSchema,
  recheckMarkdocTagSchema,
  recheckRuleObjectSchema,
} from '@redocly/config';

// `@redocly/config` also gives the attribute `type` the `type: 'string'` keyword.
// AJV then reports two errors for a `type` that is not a string.
const MARKDOC_ATTRIBUTE_SCHEMA = {
  ...recheckMarkdocAttributeSchema,
  properties: {
    ...recheckMarkdocAttributeSchema.properties,
    type: { enum: recheckMarkdocAttributeSchema.properties.type.enum },
  },
};

export const MARKDOC_TAG_SCHEMA = {
  ...recheckMarkdocTagSchema,
  properties: {
    ...recheckMarkdocTagSchema.properties,
    attributes: { type: 'object', additionalProperties: MARKDOC_ATTRIBUTE_SCHEMA },
  },
};

// picomatch throws on an empty glob pattern, and an empty `exceptions.lines` text is in
// each line, so it turns the rule off. The `@redocly/config` rule schema accepts both.
const NON_EMPTY_STRING_LIST_SCHEMA = { type: 'array', items: { type: 'string', minLength: 1 } };

// The engine checks each rule after core merges the presets into it, so a rule must be
// complete here. `@redocly/config` checks the block as the user writes it, where a rule
// can change only some keys of a preset rule. AJV fills in the defaults.
const RULE_SCHEMA = {
  ...recheckRuleObjectSchema,
  properties: {
    ...recheckRuleObjectSchema.properties,
    severity: { ...recheckRuleObjectSchema.properties.severity, default: 'error' },
    scope: { ...recheckRuleObjectSchema.properties.scope, default: 'all' },
    appliesTo: NON_EMPTY_STRING_LIST_SCHEMA,
    excludes: NON_EMPTY_STRING_LIST_SCHEMA,
    exceptions: {
      ...recheckRuleObjectSchema.properties.exceptions,
      properties: {
        ...recheckRuleObjectSchema.properties.exceptions.properties,
        files: NON_EMPTY_STRING_LIST_SCHEMA,
        lines: NON_EMPTY_STRING_LIST_SCHEMA,
      },
    },
    assertions: { ...recheckRuleObjectSchema.properties.assertions, minProperties: 1 },
  },
  required: ['severity', 'message', 'assertions'],
};

export const RECHECK_CONFIG_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  properties: {
    // Applies to every rule, before each rule's own `excludes`. Not a rule.
    excludes: recheckConfigSchema.properties.excludes,
    // Off by default, because Liquid and Jinja use the same {% %} delimiters.
    // `true` means `{ schema: 'framework' }`. `realm` is the deprecated name of
    // `framework`. `schema: false` parses Markdoc without checking tags against a schema.
    //
    // Uses `if`/`then`/`else` instead of `oneOf: [boolean, object]`, because
    // `oneOf` would also report "must be boolean" for an invalid object.
    markdoc: {
      if: { type: 'object' },
      then: {
        ...recheckMarkdocObjectSchema,
        properties: {
          // `@redocly/config` also accepts `schema: true`.
          schema: { enum: ['framework', 'realm', false] },
          extend: {
            ...recheckMarkdocObjectSchema.properties.extend,
            properties: {
              ...recheckMarkdocObjectSchema.properties.extend.properties,
              tags: { type: 'object', additionalProperties: MARKDOC_TAG_SCHEMA },
            },
            // The configuration linter of core does not accept `anyOf` in a
            // `@redocly/config` schema, so only the engine checks this.
            anyOf: [{ required: ['tags'] }, { required: ['tagsFile'] }],
          },
        },
      },
      else: { type: 'boolean' },
    },
  },
  patternProperties: {
    // Rule keys are `<namespace>/<name>`, for example `recheck/x` or
    // `google/no-latinisms`. Presets use their own namespace so they can be
    // combined without key clashes.
    '^[a-z][a-z0-9-]*/[a-z0-9-_]+$': RULE_SCHEMA,
  },
  additionalProperties: false,
};

// A rule override in `apiDescriptions.rules` has the fields of a rule, and none is required.
export const RULE_OVERRIDE_SCHEMA = {
  type: 'object',
  properties: RULE_SCHEMA.properties,
  additionalProperties: false,
};
