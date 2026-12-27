---
slug: /docs/cli/rules/recommended
seo:
  title: Recommended ruleset (CLI v2)
  description: See the errors and warnings included in the recommended ruleset for Redocly CLI v2.
---

# Recommended ruleset

These are the rules in the `recommended` set, grouped by their severity.

Errors:

- [no-dependsOn-cycles](./arazzo/no-dependsOn-cycles.md)
- [no-empty-servers](./oas/no-empty-servers.md)
- [no-enum-type-mismatch](./common/no-enum-type-mismatch.md)
- [no-identical-paths](./oas/no-identical-paths.md)
- [no-message-expression-without-asyncapi](./arazzo/no-message-expression-without-asyncapi.md)
- [no-path-trailing-slash](./oas/no-path-trailing-slash.md)
- [no-schema-type-mismatch](./common/no-schema-type-mismatch.md)
- [no-server-trailing-slash](./oas/no-server-trailing-slash.md)
- [no-server-variables-empty-enum](./oas/no-server-variables-empty-enum.md)
- [no-step-requestBody-with-workflowId](./arazzo/no-step-requestBody-with-workflowId.md)
- [no-undefined-server-variable](./oas/no-undefined-server-variable.md)
- [no-unresolved-refs](./common/no-unresolved-refs.md)
- [nullable-type-sibling](./oas/nullable-type-sibling.md)
- [operation-operationId-unique](./oas/operation-operationId-unique.md)
- [operation-operationId-url-safe](./oas/operation-operationId-url-safe.md)
- [operation-parameters-unique](./oas/operation-parameters-unique.md)
- [operation-summary](./oas/operation-summary.md)
- [outputs-defined](./arazzo/outputs-defined.md)
- [parameters-unique](./arazzo/parameters-unique.md)
- [path-declaration-must-exist](./oas/path-declaration-must-exist.md)
- [path-not-include-query](./oas/path-not-include-query.md)
- [path-parameters-defined](./oas/path-parameters-defined.md)
- [security-defined](./oas/security-defined.md)
- [sourceDescription-name-unique](./arazzo/sourceDescription-name-unique.md)
- [sourceDescription-type](./arazzo/sourceDescription-type.md)
- [sourceDescriptions-not-empty](./arazzo/sourceDescriptions-not-empty.md)
- [spec-action-mutually-exclusive-fields](./arazzo/spec-action-mutually-exclusive-fields.md)
- [spec-action-stepId-defined](./arazzo/spec-action-stepId-defined.md)
- [spec-action-workflowId-defined](./arazzo/spec-action-workflowId-defined.md)
- [spec-components-invalid-map-name](./oas/spec-components-invalid-map-name.md)
- [spec-example-values](./oas/spec-example-values.md)
- [spec-no-invalid-additionalOperations](./oas/spec-no-invalid-additionalOperations.md)
- [spec-no-invalid-encoding-combinations](./oas/spec-no-invalid-encoding-combinations.md)
- [spec-no-invalid-jsonpath-expressions](./arazzo/spec-no-invalid-jsonpath-expressions.md)
- [spec-no-invalid-runtime-expressions](./arazzo/spec-no-invalid-runtime-expressions.md)
- [spec-no-invalid-tag-parents](./oas/spec-no-invalid-tag-parents.md)
- [spec-no-invalid-xml-combinations](./oas/spec-no-invalid-xml-combinations.md)
- [spec-outputs-invalid-map-name](./arazzo/spec-outputs-invalid-map-name.md)
- [spec-querystring-parameters (Arazzo)](./arazzo/spec-querystring-parameters.md)
- [spec-reusableObject-reference-defined](./arazzo/spec-reusableObject-reference-defined.md)
- [spec-sourceDescriptions-defined](./arazzo/spec-sourceDescriptions-defined.md)
- [spec-step-action-asyncapi](./arazzo/spec-step-action-asyncapi.md)
- [spec-step-channelPath-asyncapi](./arazzo/spec-step-channelPath-asyncapi.md)
- [spec-step-correlationId-receive](./arazzo/spec-step-correlationId-receive.md)
- [spec-step-dependsOn-defined](./arazzo/spec-step-dependsOn-defined.md)
- [spec-step-mutually-exclusive-fields](./arazzo/spec-step-mutually-exclusive-fields.md)
- [spec-step-operationId-resolved](./arazzo/spec-step-operationId-resolved.md)
- [spec-step-parameters-in-required](./arazzo/spec-step-parameters-in-required.md)
- [spec-step-workflowId-defined](./arazzo/spec-step-workflowId-defined.md)
- [step-dependsOn-unique](./arazzo/step-dependsOn-unique.md)
- [stepId-unique](./arazzo/stepId-unique.md)
- [struct](./common/struct.md)
- [workflow-dependsOn](./arazzo/workflow-dependsOn.md)
- [workflowId-unique](./arazzo/workflowId-unique.md)

Warnings:

- [configurable rules](./configurable-rules.md)
- [criteria-unique](./arazzo/criteria-unique.md)
- [info-license](./oas/info-license.md)
- [info-license-strict](./oas/info-license-strict.md)
- [no-ambiguous-paths](./oas/no-ambiguous-paths.md)
- [no-duplicated-enum-values](./common/no-duplicated-enum-values.md)
- [no-duplicated-tag-names](./oas/no-duplicated-tag-names.md)
- [no-endless-workflow-calls](./arazzo/no-endless-workflow-calls.md)
- [no-illogical-composition-keywords](./oas/no-illogical-composition-keywords.md)
- [no-invalid-media-type-examples](./oas/no-invalid-media-type-examples.md)
- [no-invalid-parameter-examples](./oas/no-invalid-parameter-examples.md)
- [no-invalid-schema-examples](./oas/no-invalid-schema-examples.md)
- [no-required-schema-properties-undefined](./common/no-required-schema-properties-undefined.md)
- [no-server-example.com](./oas/no-server-example-com.md)
- [no-unsafe-markdown](./common/no-unsafe-markdown.md)
- [no-unused-components](./oas/no-unused-components.md)
- [operation-2xx-response](./oas/operation-2xx-response.md)
- [operation-4xx-response](./oas/operation-4xx-response.md)
- [operation-operationId](./oas/operation-operationId.md)
- [requestBody-replacements-unique](./arazzo/requestBody-replacements-unique.md)
- [security-scopes-defined](./common/security-scopes-defined.md)
- [spec-discriminator-defaultMapping](./oas/spec-discriminator-defaultMapping.md)
- [spec-no-invalid-parameter-combinations](./oas/spec-no-invalid-parameter-combinations.md)
- [spec-ref-siblings](./oas/spec-ref-siblings.md)
- [step-onFailure-unique](./arazzo/step-onFailure-unique.md)
- [step-onSuccess-unique](./arazzo/step-onSuccess-unique.md)
- [tag-description](./oas/tag-description.md)

## Recommended strict ruleset

There is also a `recommended-strict` version of `recommended`, which elevates all warnings to errors.

## Ruleset template

A copy-pastable version of this ruleset is available as a [ruleset template](./ruleset-templates.md).
