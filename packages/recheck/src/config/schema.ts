// Shape of one Markdoc tag attribute. It matches `MarkdocAttributeSchema` in
// parser/markdoc/schema.ts. Unknown keys are errors.
const MARKDOC_ATTRIBUTE_SCHEMA = {
  type: 'object',
  properties: {
    type: { enum: ['string', 'number', 'boolean'] },
    required: { type: 'boolean' },
    // `oneOf` instead of a `type` array, because AJV strict mode warns about the array form.
    default: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }] },
    enum: { type: 'array', items: { type: 'string' }, minItems: 1 },
    dynamic: { type: 'boolean' },
  },
  required: ['type'],
  additionalProperties: false,
};

export const MARKDOC_TAG_SCHEMA = {
  type: 'object',
  properties: {
    selfClosing: { type: 'boolean' },
    attributes: {
      type: 'object',
      additionalProperties: MARKDOC_ATTRIBUTE_SCHEMA,
    },
  },
  additionalProperties: false,
};

// Rule keys are `<namespace>/<name>`, for example `recheck/x` or
// `google/no-latinisms`. Presets use their own namespace so they can be
// combined without key clashes.
const RULE_KEY_PATTERN = '^[a-z][a-z0-9-]*/[a-z0-9-_]+$';

export const RECHECK_CONFIG_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  properties: {
    // Applies to every rule, before each rule's own `excludes`. Not a rule.
    excludes: {
      type: 'array',
      items: { type: 'string', minLength: 1 },
    },
    // Off by default, because Liquid and Jinja use the same {% %} delimiters.
    // `true` means `{ schema: 'framework' }`. `realm` is the deprecated name of
    // `framework`. `schema: false` parses Markdoc without checking tags against a schema.
    //
    // Uses `if`/`then`/`else` instead of `oneOf: [boolean, object]`, because
    // `oneOf` would also report "must be boolean" for an invalid object.
    markdoc: {
      if: { type: 'object' },
      then: {
        type: 'object',
        properties: {
          schema: { enum: ['framework', 'realm', false] },
          extend: {
            type: 'object',
            properties: {
              tags: { type: 'object', additionalProperties: MARKDOC_TAG_SCHEMA },
              // YAML file of tag schemas, relative to the config file. Inline `tags` win over it.
              tagsFile: { type: 'string', minLength: 1 },
            },
            anyOf: [{ required: ['tags'] }, { required: ['tagsFile'] }],
            additionalProperties: false,
          },
        },
        required: ['schema'],
        additionalProperties: false,
      },
      else: { type: 'boolean' },
    },
  },
  patternProperties: {
    [RULE_KEY_PATTERN]: {
      type: 'object',
      properties: {
        severity: {
          type: 'string',
          enum: ['off', 'info', 'warn', 'error'],
          default: 'error',
        },
        message: {
          type: 'string',
          minLength: 1,
        },
        fix: {
          type: 'boolean',
        },
        tags: {
          type: 'array',
          items: {
            type: 'string',
          },
        },
        description: {
          type: 'string',
        },
        link: {
          type: 'string',
          format: 'uri',
        },
        // Only the shape is checked here. validate.ts checks each scope term
        // afterwards, so it can give a better error message.
        scope: {
          oneOf: [
            { type: 'string', minLength: 1 },
            {
              type: 'array',
              items: { type: 'string', minLength: 1 },
              minItems: 1,
            },
          ],
          default: 'all',
        },
        // picomatch throws on an empty glob pattern.
        appliesTo: {
          type: 'array',
          items: {
            type: 'string',
            minLength: 1,
          },
        },
        excludes: {
          type: 'array',
          items: {
            type: 'string',
            minLength: 1,
          },
        },
        exceptions: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: {
                type: 'string',
                minLength: 1,
              },
            },
            // An empty text is in each line, so it turns the rule off.
            lines: {
              type: 'array',
              items: {
                type: 'string',
                minLength: 1,
              },
            },
          },
          additionalProperties: false,
        },
        assertions: {
          type: 'object',
          additionalProperties: true,
          minProperties: 1,
        },
      },
      required: ['severity', 'message', 'assertions'],
      additionalProperties: false,
    },
  },
  additionalProperties: false,
};

// A rule override in `apiDescriptions.rules` has the fields of a rule, and none is required.
export const RULE_OVERRIDE_SCHEMA = {
  type: 'object',
  properties: RECHECK_CONFIG_SCHEMA.patternProperties[RULE_KEY_PATTERN].properties,
  additionalProperties: false,
};
