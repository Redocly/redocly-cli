---
slug: /docs/cli/rules/built-in-rules
seo:
  title: Built-in rules (CLI v2)
  description: Explore built-in rules in Redocly CLI v2 to lint OpenAPI, AsyncAPI, Arazzo, Open-RPC, and Overlay descriptions.
---

# Built-in rules

The built-in rules are the ones we use ourselves and think apply to the majority of APIs.
Some have some additional [configuration](./configure-rules.md), but otherwise all you need to do is decide whether each rule should `error`, `warn` or be `off`.

All the built-in rules are listed here, roughly grouped by the OpenAPI object they apply to.
The _Special rules_ group contains rules that may apply to multiple objects or to the entire OpenAPI document.

{% admonition type="info" %}
Build [configurable rules](./configurable-rules.md) if the rule you need isn't listed.
{% /admonition %}

## Rules for each API description format

Redocly CLI can lint multiple API description formats:

- [OpenAPI](#openapi-rules)
- [AsyncAPI](#asyncapi-rules)
- [Arazzo](#arazzo-rules)
- [Open-RPC](#open-rpc-rules)
- Overlay

Visit each page for details of what the rule does, additional configuration options, and examples of it in use.

## OpenAPI rules

The rules list is split into sections.

### Special rules

- [no-unresolved-refs](./common/no-unresolved-refs.md): Every `$ref` must exist
- [no-unsafe-markdown](./common/no-unsafe-markdown.md): No potentially executable content in `description` fields
- [no-unused-components](./oas/no-unused-components.md): All components must be used (exceptions can be configured)
- [nullable-type-sibling](./oas/nullable-type-sibling.md): `nullable` must be used with a `type`
- [security-defined](./oas/security-defined.md): Security rules must be defined, either globally or per-operation
- [security-scopes-defined](./common/security-scopes-defined.md): Scopes used in security requirements must be defined in the corresponding OAuth2 security scheme
- [struct](./common/struct.md): Conform to the declared OpenAPI specification version
- [spec-components-invalid-map-name](./oas/spec-components-invalid-map-name.md): Use only alphanumeric and basic punctuation as key names in the components section
- [spec-querystring-parameters](./oas/spec-querystring-parameters.md): Enforce valid use of `in: querystring` (OpenAPI 3.2): at most one per path/operation, not mixed with `in: query`, and described with `content`
- [spec-ref-siblings](./oas/spec-ref-siblings.md): Allows only specification-permitted properties next to a `$ref`
- [spec-strict-refs](./oas/spec-strict-refs.md): Restricts the usage of the `$ref` keyword

### Info

- [info-contact](./oas/info-contact.md): Contact section is defined under `info`
- [info-license](./oas/info-license.md): License section is defined under `info`
- [info-license-strict](./oas/info-license-strict.md): License section contains a `url` to the license or an `identifier`

### Operations

- [operation-2xx-response](./oas/operation-2xx-response.md): Every operation needs at least one 2xx response
- [operation-4xx-response](./oas/operation-4xx-response.md): Every operation needs at least one 4xx response
- [operation-4xx-problem-details-rfc7807](./oas/operation-4xx-problem-details-rfc7807.md): All 4xx responses use RFC7807 format
- [operation-description](./oas/operation-description.md): Description field is required for every operation
- [operation-operationId](./oas/operation-operationId.md): OperationId is required for every operation
- [operation-operationId-unique](./oas/operation-operationId-unique.md): OperationId must be unique
- [operation-operationId-url-safe](./oas/operation-operationId-url-safe.md): OperationIds can only contain characters that are safe to use in URLs
- [operation-summary](./oas/operation-summary.md): Summary is required for every operation

### Parameters

- [array-parameter-serialization](./oas/array-parameter-serialization.md): Require `style` and `explode` for parameters with array type
- [boolean-parameter-prefixes](./oas/boolean-parameter-prefixes.md): All boolean parameter names start with a particular prefix (such as "is")
- [no-invalid-parameter-examples](./oas/no-invalid-parameter-examples.md): Parameter examples must match declared schema types
- [operation-parameters-unique](./oas/operation-parameters-unique.md): No repeated parameter names within an operation
- [parameter-description](./oas/parameter-description.md): Parameters must all have descriptions
- [path-declaration-must-exist](./oas/path-declaration-must-exist.md): Paths must define template variables where placeholders are needed
- [path-not-include-query](./oas/path-not-include-query.md): No query parameters in path declarations (declare them as parameters with `in: query`)
- [path-parameters-defined](./oas/path-parameters-defined.md): Path template variables must be defined as parameters
- [spec-no-invalid-parameter-combinations](./oas/spec-no-invalid-parameter-combinations.md): Ensures that Parameter and Header objects have valid combinations of fields

### Paths

- [no-ambiguous-paths](./oas/no-ambiguous-paths.md): No path can match more than one PathItem entry, including template variables
- [no-http-verbs-in-paths](./oas/no-http-verbs-in-paths.md): Verbs like "get" cannot be used in paths
- [path-http-verbs-order](./oas/path-http-verbs-order.md): HTTP operations on each path must follow a configured verb order
- [no-identical-paths](./oas/no-identical-paths.md): Paths cannot be identical, including template variables
- [no-path-trailing-slash](./oas/no-path-trailing-slash.md): No trailing slashes on paths
- [path-segment-plural](./oas/path-segment-plural.md): All URL segments in a path must be plural (exceptions can be configured)
- [paths-kebab-case](./oas/paths-kebab-case.md): Paths must be in `kebab-case` format
- [spec-no-invalid-additionalOperations](./oas/spec-no-invalid-additionalOperations.md): The `additionalOperations` map of a path item must not hold a method that has its own field, such as `GET`

### Requests, Responses, and Schemas

- [component-name-unique](./oas/component-name-unique.md): Check for schema-wide unique naming of parameters, schemas, request bodies and responses
- [no-duplicated-enum-values](./common/no-duplicated-enum-values.md): All values in an `enum` must be unique
- [no-enum-type-mismatch](./common/no-enum-type-mismatch.md): Enum options must match the data type declared in the schema
- [no-example-value-and-externalValue](./oas/no-example-value-and-externalValue.md): Deprecated in favor of `spec-example-values`
- [no-illogical-composition-keywords](./oas/no-illogical-composition-keywords.md): `oneOf`, `anyOf`, and `allOf` must combine schemas a value can actually match
- [no-invalid-media-type-examples](./oas/no-invalid-media-type-examples.md): Example request bodies must match the declared schema
- [no-mixed-number-range-constraints](./common/no-mixed-number-range-constraints.md): Ensures that schemas do not use both `maximum` and `exclusiveMaximum` (or both `minimum` and `exclusiveMinimum`) at the same time.
- [no-invalid-schema-examples](./oas/no-invalid-schema-examples.md): Schema examples must match declared types
- [no-required-schema-properties-undefined](./common/no-required-schema-properties-undefined.md): All properties marked as required must be defined
- [no-schema-type-mismatch](./common/no-schema-type-mismatch.md): Detects schemas with type mismatches between object and items fields, and array and properties fields.
- [request-contains-parameter](./oas/request-contains-parameter.md): List parameters that operations must define
- [request-mime-type](./oas/request-mime-type.md): Configure allowed mime types for requests
- [response-mime-type](./oas/response-mime-type.md): Configure allowed mime types for responses
- [response-contains-header](./oas/response-contains-header.md): List headers that must be included with specific response types
- [response-contains-property](./oas/response-contains-property.md): Specify properties that should be present in specific response types
- [scalar-property-missing-example](./oas/scalar-property-missing-example.md): All required scalar (non-object) properties must have examples defined
- [spec-discriminator-defaultMapping](./oas/spec-discriminator-defaultMapping.md): Ensures that discriminator objects with optional `propertyName` include a `defaultMapping` field
- [spec-example-values](./oas/spec-example-values.md): Ensures that example objects have valid field combinations
- [spec-no-invalid-encoding-combinations](./oas/spec-no-invalid-encoding-combinations.md): Ensures that MediaType objects have valid combinations of encoding fields
- [spec-no-invalid-xml-combinations](./oas/spec-no-invalid-xml-combinations.md): Ensures that XML objects do not use `nodeType` together with the deprecated `attribute` or `wrapped` field
- [required-string-property-missing-min-length](./oas/required-string-property-missing-min-length.md): All required properties of type string must have a `minLength` configured

### Servers

- [no-empty-servers](./oas/no-empty-servers.md): Servers array must be defined
- [no-server-example.com](./oas/no-server-example-com.md): `example.com` is not acceptable as a server URL
- [no-server-trailing-slash](./oas/no-server-trailing-slash.md): Server URLs cannot end with a slash (paths usually start with a slash)
- [no-server-variables-empty-enum](./oas/no-server-variables-empty-enum.md): Require that enum values are set if variables are used in server definition
- [no-undefined-server-variable](./oas/no-undefined-server-variable.md): All variables in server definition must be defined

### Tags

- [no-duplicated-tag-names](./oas/no-duplicated-tag-names.md): No duplicated tag names
- [operation-singular-tag](./oas/operation-singular-tag.md): Each operation may only have one tag
- [operation-tag-defined](./oas/operation-tag-defined.md): Tags can only be used if they are defined at the top level
- [spec-no-invalid-tag-parents](./oas/spec-no-invalid-tag-parents.md): Tag parent references must be properly defined and free of circular dependencies
- [tag-description](./oas/tag-description.md): Tags must have descriptions
- [tags-alphabetical](./oas/tags-alphabetical.md): Tags in the top-level `tags` section must appear alphabetically

## AsyncAPI rules

Use the rules in this section for AsyncAPI-specific linting.
Other rules, such as the `struct` and `info.*`, also apply to AsyncAPI.

- [channels-kebab-case](./async/channels-kebab-case.md): Channels must be in `kebab-case` format
- [no-channel-trailing-slash](./async/no-channel-trailing-slash.md): No trailing slashes on channels
- [security-defined](./async/security-defined.md): Security scheme names referenced from operations or servers must be defined in `components.securitySchemes`
- [spec-ref-siblings](./oas/spec-ref-siblings.md): Allows only specification-permitted properties next to a `$ref`

## Arazzo rules

Within the Arazzo family of rules, there are rules for the main Arazzo specification format, and some additional rules for extensions supported by Respect, the Redocly testing utility.

### Arazzo

- [criteria-unique](./arazzo/criteria-unique.md): the criteria list must not contain duplicated assertions
- [no-dependsOn-cycles](./arazzo/no-dependsOn-cycles.md): workflows or steps must not depend on each other in a cycle, because they can never run
- [no-endless-workflow-calls](./arazzo/no-endless-workflow-calls.md): workflows must not call each other from their first steps, because no step can ever complete
- [no-message-expression-without-asyncapi](./arazzo/no-message-expression-without-asyncapi.md): the `$message` runtime expression must not be used in a step that calls an OpenAPI operation or a workflow (Arazzo 1.1)
- [no-step-requestBody-with-workflowId](./arazzo/no-step-requestBody-with-workflowId.md): a step that uses `workflowId` should not define `requestBody`
- [outputs-defined](./arazzo/outputs-defined.md): the output value should be defined before usage
- [parameters-unique](./arazzo/parameters-unique.md): the `parameters` list must not include duplicate parameters
- [requestBody-replacements-unique](./arazzo/requestBody-replacements-unique.md): the `replacements` of the `requestBody` object must be unique
- [sourceDescription-name-unique](./arazzo/sourceDescription-name-unique.md): the `name` property of the `sourceDescription` object must be unique across all source descriptions
- [sourceDescription-type](./arazzo/sourceDescription-type.md): the `type` property of the `sourceDescription` object, when present, must be a supported type
- [spec-action-mutually-exclusive-fields](./arazzo/spec-action-mutually-exclusive-fields.md): a success or failure action must use only one of `stepId` and `workflowId`
- [spec-action-stepId-defined](./arazzo/spec-action-stepId-defined.md): the `stepId` of a success or failure action must reference a step defined in the current workflow
- [spec-action-workflowId-defined](./arazzo/spec-action-workflowId-defined.md): the `workflowId` of a success or failure action must reference an existing workflow
- [spec-no-invalid-jsonpath-expressions](./arazzo/spec-no-invalid-jsonpath-expressions.md): the JSONPath expressions of a criterion, a selector object, and a payload replacement must follow the RFC 9535 syntax
- [spec-no-invalid-runtime-expressions](./arazzo/spec-no-invalid-runtime-expressions.md): the runtime expressions in the `outputs`, the `context` of a criterion or a selector, the `reference` of a reusable object, and the `operationPath` or the `channelPath` of a step must be valid
- [spec-outputs-invalid-map-name](./arazzo/spec-outputs-invalid-map-name.md): the names in the `outputs` of a workflow or a step must match the regular expression `^[a-zA-Z0-9\.\-_]+$`
- [spec-querystring-parameters](./arazzo/spec-querystring-parameters.md): a step must use at most one `querystring` parameter and must not mix it with `query` parameters (Arazzo 1.1)
- [spec-reusableObject-reference-defined](./arazzo/spec-reusableObject-reference-defined.md): the `reference` of a reusable object must link to a parameter, a success action, or a failure action defined in `components`
- [spec-sourceDescriptions-defined](./arazzo/spec-sourceDescriptions-defined.md): a `$sourceDescriptions.<name>` reference must use the `name` of a source description defined in `sourceDescriptions`, and the `operationPath` and the `channelPath` of a step must reference a source description
- [spec-step-action-asyncapi](./arazzo/spec-step-action-asyncapi.md): a step that calls an AsyncAPI operation must have the `action` field, and a step that calls an OpenAPI operation or runs a workflow must not have it (Arazzo 1.1)
- [spec-step-channelPath-asyncapi](./arazzo/spec-step-channelPath-asyncapi.md): the `channelPath` of a step must reference an AsyncAPI source description (Arazzo 1.1)
- [spec-step-correlationId-receive](./arazzo/spec-step-correlationId-receive.md): a step with a `correlationId` must be an AsyncAPI step with `action: receive` (Arazzo 1.1)
- [spec-step-dependsOn-defined](./arazzo/spec-step-dependsOn-defined.md): each value in the `dependsOn` list of a step must reference a defined step (Arazzo 1.1)
- [spec-step-mutually-exclusive-fields](./arazzo/spec-step-mutually-exclusive-fields.md): a step must use only one of its mutually exclusive operation fields
- [spec-step-operationId-resolved](./arazzo/spec-step-operationId-resolved.md): the `operationId` of a step must resolve to an operation in a source description
- [spec-step-parameters-in-required](./arazzo/spec-step-parameters-in-required.md): a parameter must define the `in` field, unless it only reaches steps that use `workflowId`
- [spec-step-workflowId-defined](./arazzo/spec-step-workflowId-defined.md): the `workflowId` of a step must reference an existing workflow
- [stepId-unique](./arazzo/stepId-unique.md): the `stepId` must be unique amongst all steps described in the workflow
- [step-dependsOn-unique](./arazzo/step-dependsOn-unique.md): a step must not be listed more than once in the `dependsOn` list of a step (Arazzo 1.1)
- [step-onFailure-unique](./arazzo/step-onFailure-unique.md): the `onFailure` actions of the `step` object must be unique
- [step-onSuccess-unique](./arazzo/step-onSuccess-unique.md): the `onSuccess` actions of the `step` object must be unique
- [workflow-dependsOn](./arazzo/workflow-dependsOn.md): the items in the `workflow` `dependsOn` property must exist and be unique
- [workflowId-unique](./arazzo/workflowId-unique.md): the `workflowId` property must be unique across all workflows
- [sourceDescriptions-not-empty](./arazzo/sourceDescriptions-not-empty.md): the `sourceDescriptions` must be defined and the list must have at least one entry.

### Respect

The below rules are being migrated to Respect:

- [no-criteria-xpath](./respect/no-criteria-xpath.md): the `xpath` type criteria is not supported by Respect.
- [no-x-security-both-scheme-and-scheme-name](./respect/no-x-security-both-scheme-and-scheme-name.md): forbids using both `scheme` and `schemeName` in the same `x-security` item
- [no-x-security-scheme-name-without-openapi](./respect/no-x-security-scheme-name-without-openapi.md): the `x-security` can't use `schemeName` when Step request is described with `x-operation`.
- [x-security-scheme-name-reference](./respect/x-security-scheme-name-reference.md): when multiple `sourceDescriptions` exist, `workflow.x-security.schemeName` must reference a source description (for example, `$sourceDescriptions.{name}.schemeName`)
- [x-security-scheme-required-values](./respect/x-security-scheme-required-values.md): validate that `x-security` have all required `values` described according to the used `scheme`.

## Overlay rules

Rules for the main Overlay specification format.

### Overlay

- [info-contact](./overlay/info-contact.md): Contact section is defined under `info`
- [spec-ref-siblings](./oas/spec-ref-siblings.md): Allows only specification-permitted properties next to a `$ref`
- [no-unresolved-refs](./common/no-unresolved-refs.md): Every `$ref` must exist

## Open-RPC rules

Use the rules in this section for Open-RPC specific linting.

- [struct](./common/struct.md): Conform to the declared Open-RPC specification version
- [no-unresolved-refs](./common/no-unresolved-refs.md): Every `$ref` must exist
- [no-unused-components](./oas/no-unused-components.md): All components must be used (exceptions can be configured)
- [spec-no-duplicated-method-params](./openrpc/spec-no-duplicated-method-params.md): The list of parameters must not include duplicated parameters
- [spec-no-required-params-after-optional](./openrpc/spec-no-required-params-after-optional.md): Required parameters must be positioned before optional parameters
- [spec-ref-siblings](./oas/spec-ref-siblings.md): Allows only specification-permitted properties next to a `$ref`
- [info-contact](./oas/info-contact.md): Contact section is defined under `info`
- [info-license](./oas/info-license.md): License section is defined under `info`

## Rule ideas

Apart from built-in rules, Redocly CLI supports [configurable rules](../rules/configurable-rules.md) and [custom plugins](../custom-plugins/index.md).
However, if you have an idea for a built-in rule you believe benefits the greater API community, please [open an issue](https://github.com/Redocly/redocly-cli/issues/new?template=feature_request.md&title=Rule%20request%3A%20) in the Redocly CLI repository.

## Resources

- Learn more about [API linting](../api-standards.md), or follow the [guide to configuring a ruleset](../guides/configure-rules.md).
- Visit the [documentation on per-API configuration](../configuration/apis.md).
- If you didn't find the rule you need, build a [configurable rule](./configurable-rules.md) for a perfect linting fit.
