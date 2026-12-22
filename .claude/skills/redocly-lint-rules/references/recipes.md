# Recipes for configurable rules

A check that looks like plugin work usually needs one of these.
Try them before you choose a plugin.

**Gate a check about paths with the paths map.**
The type that holds a path also holds webhook names and callback keys.
So a rule about the shape of a URL also reports those unless the gate names the paths map:

```yaml
rule/put-path-ends-with-parameter:
  subject:
    type: Operation
    filterInParentKeys: [put]
  assertions:
    defined: false
  where:
    - subject:
        type: Paths # without this entry the rule also reports webhooks and callbacks
      assertions:
        defined: true
    - subject:
        type: PathItem
        matchParentKeys: /[^}]$/
      assertions:
        defined: true
```

Run `--type=<Type> --parents` on the type you want to target.
Every chain it prints is a place where the rule reports, and each chain you do not want needs a gate entry.

**Require a value, not only a key.**
`additionalProperties` must not sit beside `properties`, but `additionalProperties: false` stays permitted:

```yaml
rule/no-additional-properties-with-properties:
  subject:
    type: Schema
    property: additionalProperties
  assertions:
    const: false
  where:
    - subject:
        type: Schema
        property: properties
      assertions:
        defined: true
```

**Guard a value gate against an absent value.**
The `defined: true` keeps this rule off a schema that declares no `type`:

```yaml
rule/array-items:
  subject:
    type: Schema
  assertions:
    required: [items]
  where:
    - subject:
        type: Schema
        property: type
      assertions:
        const: array
        defined: true
  message: The 'items' field is required for schemas of array type.
```

A value assertion cannot match a list, so this gate misses the OpenAPI 3.1 union form `type: [array, 'null']`.
Cover that version with a second entry, or report that the rule is narrower than the source.

**Locate by ancestor, and skip the levels between.**
"The media types of the 200 and 400 responses of one path" needs two gate entries.
It needs no entry for the operation or the responses map:

```yaml
rule/health-media-type:
  subject:
    type: MediaTypesMap # keys, so `const` checks the media type itself
  assertions:
    const: application/health+json
  where:
    - subject:
        type: PathItem
        matchParentKeys: '/health'
      assertions:
        defined: true # a pure gate: this ancestor must exist
    - subject:
        type: Response
        filterInParentKeys: ['200', '400']
      assertions:
        defined: true
```

**Filter the subject from the gate, and exclude with it.**

```yaml
rule/post-should-define-requestBody:
  subject:
    type: Operation
  assertions:
    required: [requestBody]
  where:
    - subject:
        type: PathItem
        matchParentKeys: /^([\w-\{\}/.](?<!/actions))*$/ # the lookbehind excludes a URI shape
      assertions:
        defined: true
    - subject:
        type: Operation # the subject's own type, in the last entry
        filterInParentKeys: [post]
      assertions:
        disallowed: [deprecated] # a filter, so a deprecated operation drops out
```

**Gate on the value of an ancestor**, to say "only inside a node that looks like this":

```yaml
where:
  - subject:
      type: Operation
      property: deprecated
    assertions:
      defined: true
      const: true
```

**Combine assertions in one rule.**
All of them must hold:

```yaml
assertions:
  requireAny: [minLength, maxLength, enum]
  mutuallyRequired: [minLength, maxLength]
```

**Match without case.**
`pattern` and `notPattern` accept inline regular expression flags, so a header-name check needs no plugin:

```yaml
assertions:
  notPattern: '/^(authorization|content-type|accept)$/i'
```

**Assert on the reference, not on the resolved value.**
`ref: true` requires a `$ref`, `ref: false` requires an inline value, and a string requires the unresolved `$ref` to match:

```yaml
subject:
  type: MediaType
  property: schema
assertions:
  ref: /^#\/components\/.*/
```

**Bound a list.**
`minLength` and `maxLength` apply to lists and to strings, so a list type as the subject limits how many members it holds.
Use `maxLength: 1` for a single server.

**Forbid a node type.**
A subject with `defined: false` and no `property` rejects a construct anywhere in the description.

**Record an exception.**
When the rule is correct and a few nodes are real exceptions, keep the pattern strict and record those nodes in `.redocly.lint-ignore.yaml`.

**YAML gotcha.**
Quote a `message` that holds a colon followed by a space, or the config fails to parse:

```yaml
message: 'Schemas with type: array must define items.'
```
