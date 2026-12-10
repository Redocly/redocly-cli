---
slug: /docs/cli/rules/spec
seo:
  title: Spec ruleset in Redocly CLI
  description: Enforce strict specification compliance for OpenAPI and Arazzo descriptions with the spec ruleset in Redocly CLI.
---

# Spec ruleset

This ruleset strictly follows the specifications.
All the rules are of severity `error`:

- [criteria-unique](./arazzo/criteria-unique.md)
- [no-duplicated-tag-names](./oas/no-duplicated-tag-names.md)
- [spec-no-invalid-tag-parents](./oas/spec-no-invalid-tag-parents.md)
- [no-identical-paths](./oas/no-identical-paths.md)
- [no-server-variables-empty-enum](./oas/no-server-variables-empty-enum.md) (OpenAPI 3.1 and 3.2)
- [no-undefined-server-variable](./oas/no-undefined-server-variable.md)
- [no-unresolved-refs](./common/no-unresolved-refs.md)
- [nullable-type-sibling](./oas/nullable-type-sibling.md)
- [operation-operationId-unique](./oas/operation-operationId-unique.md)
- [operation-parameters-unique](./oas/operation-parameters-unique.md)
- [outputs-defined](./arazzo/outputs-defined.md)
- [parameters-unique](./arazzo/parameters-unique.md)
- [path-declaration-must-exist](./oas/path-declaration-must-exist.md)
- [path-not-include-query](./oas/path-not-include-query.md)
- [path-parameters-defined](./oas/path-parameters-defined.md)
- [requestBody-replacements-unique](./arazzo/requestBody-replacements-unique.md)
- [sourceDescription-name-unique](./arazzo/sourceDescription-name-unique.md)
- [sourceDescription-type](./arazzo/sourceDescription-type.md)
- [sourceDescriptions-not-empty](./arazzo/sourceDescriptions-not-empty.md)
- [spec-action-stepId-defined](./arazzo/spec-action-stepId-defined.md)
- [spec-components-invalid-map-name](./oas/spec-components-invalid-map-name.md)
- [spec-discriminator-defaultMapping](./oas/spec-discriminator-defaultMapping.md)
- [spec-example-values](./oas/spec-example-values.md)
- [spec-no-invalid-additionalOperations](./oas/spec-no-invalid-additionalOperations.md)
- [spec-no-invalid-encoding-combinations](./oas/spec-no-invalid-encoding-combinations.md)
- [spec-no-invalid-jsonpath-expressions](./arazzo/spec-no-invalid-jsonpath-expressions.md)
- [spec-no-invalid-parameter-combinations](./oas/spec-no-invalid-parameter-combinations.md)
- [spec-no-invalid-runtime-expressions](./arazzo/spec-no-invalid-runtime-expressions.md)
- [spec-no-invalid-tag-parents](./oas/spec-no-invalid-tag-parents.md)
- [spec-no-invalid-xml-combinations](./oas/spec-no-invalid-xml-combinations.md)
- [spec-outputs-invalid-map-name](./arazzo/spec-outputs-invalid-map-name.md)
- [spec-ref-siblings](./oas/spec-ref-siblings.md)
- [spec-strict-refs](./oas/spec-strict-refs.md)
- [spec-action-mutually-exclusive-fields](./arazzo/spec-action-mutually-exclusive-fields.md)
- [spec-action-workflowId-defined](./arazzo/spec-action-workflowId-defined.md)
- [spec-querystring-parameters (Arazzo)](./arazzo/spec-querystring-parameters.md)
- [spec-reusableObject-reference-defined](./arazzo/spec-reusableObject-reference-defined.md)
- [spec-sourceDescriptions-defined](./arazzo/spec-sourceDescriptions-defined.md)
- [spec-step-dependsOn-defined](./arazzo/spec-step-dependsOn-defined.md)
- [spec-step-mutually-exclusive-fields](./arazzo/spec-step-mutually-exclusive-fields.md)
- [spec-step-operationId-resolved](./arazzo/spec-step-operationId-resolved.md)
- [spec-step-parameters-in-required](./arazzo/spec-step-parameters-in-required.md)
- [spec-step-workflowId-defined](./arazzo/spec-step-workflowId-defined.md)
- [step-onFailure-unique](./arazzo/step-onFailure-unique.md)
- [step-onSuccess-unique](./arazzo/step-onSuccess-unique.md)
- [stepId-unique](./arazzo/stepId-unique.md)
- [struct](./common/struct.md)
- [workflow-dependsOn](./arazzo/workflow-dependsOn.md)
- [workflowId-unique](./arazzo/workflowId-unique.md)
