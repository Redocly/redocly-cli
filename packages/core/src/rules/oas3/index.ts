import type { Oas3RuleSet } from '../../oas-types.js';
import type { Oas3Rule } from '../../visitors.js';
import { Assertions } from '../common/assertions/index.js';
import { InfoContact } from '../common/info-contact.js';
import { InfoLicenseStrict } from '../common/info-license-strict.js';
import { InfoLicense } from '../common/info-license.js';
import { NoAmbiguousPaths } from '../common/no-ambiguous-paths.js';
import { NoDuplicatedEnumValues } from '../common/no-duplicated-enum-values.js';
import { NoDuplicatedTagNames } from '../common/no-duplicated-tag-names.js';
import { NoEnumTypeMismatch } from '../common/no-enum-type-mismatch.js';
import { NoHttpVerbsInPaths } from '../common/no-http-verbs-in-paths.js';
import { NoIdenticalPaths } from '../common/no-identical-paths.js';
import { NoInvalidParameterExamples } from '../common/no-invalid-parameter-examples.js';
import { NoInvalidSchemaExamples } from '../common/no-invalid-schema-examples.js';
import { NoMixedNumberRangeConstraints } from '../common/no-mixed-number-range-constraints.js';
import { NoPathTrailingSlash } from '../common/no-path-trailing-slash.js';
import { NoRequiredSchemaPropertiesUndefined } from '../common/no-required-schema-properties-undefined.js';
import { NoSchemaTypeMismatch } from '../common/no-schema-type-mismatch.js';
import { NoUnresolvedRefs } from '../common/no-unresolved-refs.js';
import { NoUnsafeMarkdown } from '../common/no-unsafe-markdown.js';
import { Operation2xxResponse } from '../common/operation-2xx-response.js';
import { Operation4xxResponse } from '../common/operation-4xx-response.js';
import { OperationDescription } from '../common/operation-description.js';
import { OperationIdUnique } from '../common/operation-operationId-unique.js';
import { OperationIdUrlSafe } from '../common/operation-operationId-url-safe.js';
import { OperationOperationId } from '../common/operation-operationId.js';
import { OperationParametersUnique } from '../common/operation-parameters-unique.js';
import { OperationSingularTag } from '../common/operation-singular-tag.js';
import { OperationSummary } from '../common/operation-summary.js';
import { OperationTagDefined } from '../common/operation-tag-defined.js';
import { ParameterDescription } from '../common/parameter-description.js';
import { PathDeclarationMustExist } from '../common/path-declaration-must-exist.js';
import { PathHttpVerbsOrder } from '../common/path-http-verbs-order.js';
import { PathNotIncludeQuery } from '../common/path-not-include-query.js';
import { PathParamsDefined } from '../common/path-params-defined.js';
import { PathSegmentPlural } from '../common/path-segment-plural.js';
import { PathsKebabCase } from '../common/paths-kebab-case.js';
import { RequestContainsParameter } from '../common/request-contains-parameter.js';
import { RequiredStringPropertyMissingMinLength } from '../common/required-string-property-missing-min-length.js';
import { ResponseContainsHeader } from '../common/response-contains-header.js';
import { ScalarPropertyMissingExample } from '../common/scalar-property-missing-example.js';
import { SecurityDefined } from '../common/security-defined.js';
import { SecurityScopesDefined } from '../common/security-scopes-defined.js';
import { SpecStrictRefs } from '../common/spec-strict-refs.js';
import { Struct } from '../common/struct.js';
import { TagDescription } from '../common/tag-description.js';
import { TagsAlphabetical } from '../common/tags-alphabetical.js';
import { ArrayParameterSerialization } from './array-parameter-serialization.js';
import { BooleanParameterPrefixes } from './boolean-parameter-prefixes.js';
import { ComponentNameUnique } from './component-name-unique.js';
import { NoEmptyServers } from './no-empty-servers.js';
import { NoExampleValueAndExternalValue } from './no-example-value-and-externalValue.js';
import { NoIllogicalCompositionKeywords } from './no-illogical-composition-keywords.js';
import { ValidContentExamples } from './no-invalid-media-type-examples.js';
import { NoServerExample } from './no-server-example.com.js';
import { NoServerTrailingSlash } from './no-server-trailing-slash.js';
import { NoServerVariablesEmptyEnum } from './no-server-variables-empty-enum.js';
import { NoUndefinedServerVariable } from './no-undefined-server-variable.js';
import { NoUnusedComponents } from './no-unused-components.js';
import { NullableTypeSibling } from './nullable-type-sibling.js';
import { Operation4xxProblemDetailsRfc7807 } from './operation-4xx-problem-details-rfc7807.js';
import { RequestMimeType } from './request-mime-type.js';
import { ResponseContainsProperty } from './response-contains-property.js';
import { ResponseMimeType } from './response-mime-type.js';
import { SpecComponentsInvalidMapName } from './spec-components-invalid-map-name.js';
import { SpecDiscriminatorDefaultMapping } from './spec-discriminator-defaultMapping.js';
import { SpecExampleValues } from './spec-example-values.js';
import { SpecNoInvalidAdditionalOperations } from './spec-no-invalid-additionalOperations.js';
import { SpecNoInvalidEncodingCombinations } from './spec-no-invalid-encoding-combinations.js';
import { SpecNoInvalidLinkOperations } from './spec-no-invalid-link-operations.js';
import { SpecNoInvalidParameterCombinations } from './spec-no-invalid-parameter-combinations.js';
import { SpecNoInvalidTagParents } from './spec-no-invalid-tag-parents.js';
import { SpecNoInvalidXmlCombinations } from './spec-no-invalid-xml-combinations.js';
import { SpecNoUndefinedSecuritySchemes } from './spec-no-undefined-security-schemes.js';
import { SpecQuerystringParameters } from './spec-querystring-parameters.js';
import { SpecRefSiblings } from './spec-ref-siblings.js';

export const rules: Oas3RuleSet<'built-in'> = {
  struct: Struct as Oas3Rule,
  'info-contact': InfoContact as Oas3Rule,
  'info-license': InfoLicense as Oas3Rule,
  'info-license-strict': InfoLicenseStrict as Oas3Rule,
  'operation-2xx-response': Operation2xxResponse as Oas3Rule,
  'operation-4xx-response': Operation4xxResponse as Oas3Rule,
  'operation-4xx-problem-details-rfc7807': Operation4xxProblemDetailsRfc7807,
  assertions: Assertions as Oas3Rule,
  'operation-operationId-unique': OperationIdUnique as Oas3Rule,
  'operation-parameters-unique': OperationParametersUnique as Oas3Rule,
  'operation-tag-defined': OperationTagDefined as Oas3Rule,
  'no-example-value-and-externalValue': NoExampleValueAndExternalValue,
  'no-mixed-number-range-constraints': NoMixedNumberRangeConstraints as Oas3Rule,
  'no-enum-type-mismatch': NoEnumTypeMismatch as Oas3Rule,
  'no-path-trailing-slash': NoPathTrailingSlash as Oas3Rule,
  'no-empty-servers': NoEmptyServers,
  'path-declaration-must-exist': PathDeclarationMustExist as Oas3Rule,
  'operation-operationId-url-safe': OperationIdUrlSafe as Oas3Rule,
  'operation-operationId': OperationOperationId as Oas3Rule,
  'operation-summary': OperationSummary as Oas3Rule,
  'tags-alphabetical': TagsAlphabetical as Oas3Rule,
  'no-server-example.com': NoServerExample,
  'no-server-trailing-slash': NoServerTrailingSlash,
  'tag-description': TagDescription as Oas3Rule,
  'operation-description': OperationDescription as Oas3Rule,
  'no-unused-components': NoUnusedComponents,
  'path-not-include-query': PathNotIncludeQuery as Oas3Rule,
  'path-parameters-defined': PathParamsDefined as Oas3Rule,
  'path-params-defined': PathParamsDefined as Oas3Rule,
  'parameter-description': ParameterDescription as Oas3Rule,
  'operation-singular-tag': OperationSingularTag as Oas3Rule,
  'security-defined': SecurityDefined as Oas3Rule,
  'security-scopes-defined': SecurityScopesDefined as Oas3Rule,
  'no-unresolved-refs': NoUnresolvedRefs as Oas3Rule,
  'paths-kebab-case': PathsKebabCase as Oas3Rule,
  'boolean-parameter-prefixes': BooleanParameterPrefixes,
  'path-http-verbs-order': PathHttpVerbsOrder as Oas3Rule,
  'no-illogical-composition-keywords': NoIllogicalCompositionKeywords,
  'no-invalid-media-type-examples': ValidContentExamples,
  'no-identical-paths': NoIdenticalPaths as Oas3Rule,
  'no-ambiguous-paths': NoAmbiguousPaths as Oas3Rule,
  'no-undefined-server-variable': NoUndefinedServerVariable,
  'no-server-variables-empty-enum': NoServerVariablesEmptyEnum,
  'no-http-verbs-in-paths': NoHttpVerbsInPaths as Oas3Rule,
  'request-mime-type': RequestMimeType,
  'response-mime-type': ResponseMimeType,
  'path-segment-plural': PathSegmentPlural as Oas3Rule,
  'no-invalid-schema-examples': NoInvalidSchemaExamples as Oas3Rule,
  'no-invalid-parameter-examples': NoInvalidParameterExamples as Oas3Rule,
  'request-contains-parameter': RequestContainsParameter as Oas3Rule,
  'response-contains-header': ResponseContainsHeader as Oas3Rule,
  'response-contains-property': ResponseContainsProperty,
  'scalar-property-missing-example': ScalarPropertyMissingExample as Oas3Rule,
  'spec-components-invalid-map-name': SpecComponentsInvalidMapName,
  'required-string-property-missing-min-length': RequiredStringPropertyMissingMinLength,
  'spec-strict-refs': SpecStrictRefs as Oas3Rule,
  'component-name-unique': ComponentNameUnique as Oas3Rule,
  'array-parameter-serialization': ArrayParameterSerialization,
  'no-required-schema-properties-undefined': NoRequiredSchemaPropertiesUndefined as Oas3Rule,
  'no-schema-type-mismatch': NoSchemaTypeMismatch as Oas3Rule,
  'no-duplicated-enum-values': NoDuplicatedEnumValues as Oas3Rule,
  'no-unsafe-markdown': NoUnsafeMarkdown as Oas3Rule,
  'no-duplicated-tag-names': NoDuplicatedTagNames as Oas3Rule,
  'nullable-type-sibling': NullableTypeSibling,
  'spec-no-invalid-tag-parents': SpecNoInvalidTagParents,
  'spec-no-invalid-link-operations': SpecNoInvalidLinkOperations,
  'spec-no-undefined-security-schemes': SpecNoUndefinedSecuritySchemes,
  'spec-no-invalid-xml-combinations': SpecNoInvalidXmlCombinations,
  'spec-no-invalid-encoding-combinations': SpecNoInvalidEncodingCombinations,
  'spec-no-invalid-parameter-combinations': SpecNoInvalidParameterCombinations,
  'spec-discriminator-defaultMapping': SpecDiscriminatorDefaultMapping,
  'spec-example-values': SpecExampleValues,
  'spec-no-invalid-additionalOperations': SpecNoInvalidAdditionalOperations,
  'spec-querystring-parameters': SpecQuerystringParameters,
  'spec-ref-siblings': SpecRefSiblings as Oas3Rule,
};

export const preprocessors = {};
