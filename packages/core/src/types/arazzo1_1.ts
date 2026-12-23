import type { SelectorObject } from '../typings/arazzo.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { Arazzo1Types } from './arazzo.js';
import type { NodeType } from './index.js';

const SELECTOR_TYPES = ['jsonpath', 'xpath', 'jsonpointer'];

// A literal object is a Selector Object only when it has all three of its fields.
export function isSelectorObject(value: unknown): value is SelectorObject {
  if (
    !isPlainObject(value) ||
    typeof value.context !== 'string' ||
    typeof value.selector !== 'string'
  ) {
    return false;
  }
  const type = isPlainObject(value.type) ? value.type.type : value.type;
  return typeof type === 'string' && SELECTOR_TYPES.includes(type);
}

const Root: NodeType = {
  ...Arazzo1Types.Root,
  properties: {
    ...Arazzo1Types.Root.properties,
    arazzo: {
      type: 'string',
      pattern: /^1\.1\.\d+(-.+)?$/,
      description:
        'REQUIRED. This string MUST be the version number of the Arazzo Specification that the Arazzo Description uses. The arazzo field MUST be used by tooling to interpret the Arazzo Description.',
    },
    $self: {
      type: 'string',
      pattern: /^[^#]*$/,
      patternMessage:
        'The `$self` field must not contain a fragment identifier (the part that starts with `#`).',
      description:
        'This string MUST be in the form of a URI-reference as defined by [RFC3986] Section 4.1. The $self field provides the self-assigned URI of this document, which also serves as its base URI in accordance with [RFC3986] Section 5.1.1. The $self URI MUST NOT contain a fragment identifier.',
    },
  },
};

const SourceDescriptions: NodeType = {
  properties: {},
  items: (value: any) => {
    // without a `type`, it can be an OpenAPI description, the only one that has the `x-serverUrl` field
    if (value?.type === 'openapi' || (isPlainObject(value) && value.type === undefined)) {
      return 'OpenAPISourceDescription';
    } else if (value?.type === 'asyncapi') {
      return 'AsyncAPISourceDescription';
    } else {
      return 'ArazzoSourceDescription';
    }
  },
};

const AsyncAPISourceDescription: NodeType = {
  properties: {
    name: {
      type: 'string',
      description: `REQUIRED. A unique name for the source description. Tools and libraries MAY use the name to uniquely identify a source description, therefore, it is RECOMMENDED to follow common programming naming conventions. SHOULD conform to the regular expression [A-Za-z0-9_-]+.`,
    },
    type: {
      type: 'string',
      enum: ['asyncapi'],
      description: 'The type of source description. Possible values are "asyncapi".',
    },
    url: {
      type: 'string',
      description:
        'REQUIRED. A URL to a source description to be used by a workflow. If a relative reference is used, it MUST be in the form of a URI-reference as defined by [RFC3986] Section 4.2.',
    },
  },
  required: ['name', 'url'],
  extensionsPrefix: 'x-',
  description:
    'Describes a source description (such as an AsyncAPI description) that will be referenced by one or more workflows described within an Arazzo Description.',
};

// The value can be a constant (including a plain object), a runtime expression, or a Selector
// Object. As Respect does, read an object as a Selector Object only when it has all three of
// its required fields. Every other object is a constant.
const parameterValue = (value: unknown) =>
  isPlainObject(value) && 'context' in value && 'selector' in value && 'type' in value
    ? 'SelectorObject'
    : {};

const Parameter: NodeType = {
  ...Arazzo1Types.Parameter,
  properties: {
    ...Arazzo1Types.Parameter.properties,
    value: parameterValue,
    in: {
      type: 'string',
      enum: ['header', 'query', 'path', 'cookie', 'querystring'],
      description:
        'The location of the parameter. Possible values are "path", "query", "querystring", "header", or "cookie". When the step, success action, or failure action in context specifies a workflowId, then all parameters map to workflow inputs. In all other scenarios (e.g., a step specifies an operationId), the in field MUST be specified.',
    },
  },
};

// action parameters always map to the inputs of a workflow, so the `in` field is not allowed
const ActionParameter: NodeType = {
  ...Arazzo1Types.Parameter,
  properties: {
    name: Arazzo1Types.Parameter.properties.name,
    value: parameterValue,
  },
  description:
    'Describes a single parameter of a success or failure action. The parameter is passed to the workflow that the action references with workflowId as an input.',
};

const ActionParameters: NodeType = {
  properties: {},
  items: (value) => {
    if (value?.reference) {
      return 'ReusableObject';
    } else {
      return 'ActionParameter';
    }
  },
};

const Step: NodeType = {
  ...Arazzo1Types.Step,
  properties: {
    ...Arazzo1Types.Step.properties,
    channelPath: {
      type: 'string',
      description:
        'A reference to a Source Description Object combined with a JSON Pointer to reference an AsyncAPI channel. This field is mutually exclusive of the operationId, operationPath, and workflowId fields respectively. A Runtime Expression syntax MUST be used to identify the source description document.',
    },
    action: {
      type: 'string',
      enum: ['send', 'receive'],
      description:
        'Describes the intent of the message flow for an AsyncAPI operation. Possible values are "send" or "receive".',
    },
    correlationId: {
      type: 'string',
      description:
        'A Runtime Expression used to correlate a request with a response when interacting with asynchronous APIs. Applies to "receive" steps.',
    },
    timeout: {
      type: 'integer',
      minimum: 0,
      description:
        'A non-negative integer indicating the maximum amount of time (in milliseconds) to wait before timing out.',
    },
    dependsOn: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      description:
        'A list of steps that MUST be completed before this step can be executed. Each value provided MUST be a stepId.',
    },
  },
  // a channel has no direction, so a step that references one must say whether it sends or receives
  required(value) {
    return value?.channelPath === undefined ? ['stepId'] : ['stepId', 'action'];
  },
  requiredOneOf: ['x-operation', 'operationId', 'operationPath', 'channelPath', 'workflowId'],
};

const JSONPathExpression: NodeType = {
  properties: {
    type: { type: 'string', enum: ['jsonpath'] },
    version: { type: 'string', enum: ['rfc9535', 'draft-goessner-dispatch-jsonpath-00'] },
  },
  required: ['type', 'version'],
};

const XPathExpression: NodeType = {
  properties: {
    type: { type: 'string', enum: ['xpath'] },
    version: { type: 'string', enum: ['xpath-31', 'xpath-30', 'xpath-20', 'xpath-10'] },
  },
  required: ['type', 'version'],
};

const JSONPointerExpression: NodeType = {
  properties: {
    type: { type: 'string', enum: ['jsonpointer'] },
    version: { type: 'string', enum: ['rfc6901'] },
  },
  required: ['type', 'version'],
};

const ExpressionType: NodeType = {
  properties: {
    type: {
      type: 'string',
      enum: ['jsonpath', 'xpath', 'jsonpointer'],
      description:
        'REQUIRED. The selector type. The options allowed are jsonpath, xpath, or jsonpointer.',
    },
    version: {
      type: 'string',
      description:
        'REQUIRED. A short hand string representing the version of the expression type being used.',
    },
  },
  required: ['type', 'version'],
};

const expressionTypeResolver = (value: any) => {
  if (value?.type === 'jsonpath') {
    return 'JSONPathExpression';
  } else if (value?.type === 'xpath') {
    return 'XPathExpression';
  } else if (value?.type === 'jsonpointer') {
    return 'JSONPointerExpression';
  } else {
    return 'ExpressionType';
  }
};

const expressionTypeOrEnumResolver =
  (enumValues: string[], description: string, { optional = true } = {}) =>
  (value: any) => {
    if (optional && !value) {
      return undefined;
    } else if (typeof value === 'string') {
      return { enum: enumValues, description };
    } else {
      return expressionTypeResolver(value);
    }
  };

const CriterionObject: NodeType = {
  ...Arazzo1Types.CriterionObject,
  properties: {
    ...Arazzo1Types.CriterionObject.properties,
    type: expressionTypeOrEnumResolver(
      ['regex', 'jsonpath', 'simple', 'xpath'],
      'The type of condition to be applied.'
    ),
  },
};

const SelectorObject: NodeType = {
  properties: {
    context: {
      type: 'string',
      description:
        'REQUIRED. A Runtime Expression that evaluates to structured data (e.g., $response.body) the selector is applied to.',
    },
    selector: {
      type: 'string',
      description:
        'REQUIRED. The selector expression (JSONPath, XPath, or JSON Pointer) used to extract data from the context.',
    },
    type: expressionTypeOrEnumResolver(
      ['jsonpath', 'xpath', 'jsonpointer'],
      'The type of selector to be applied.',
      { optional: false }
    ),
  },
  required: ['context', 'selector', 'type'],
  extensionsPrefix: 'x-',
  description:
    'An object used to extract specific data from structured content using JSONPath, XPath, or JSON Pointer expressions.',
};

const Outputs: NodeType = {
  properties: {},
  additionalProperties: (value: any) => {
    if (isPlainObject(value)) {
      return 'SelectorObject';
    } else {
      return { type: 'string' };
    }
  },
  description:
    'A map between a friendly name and a dynamic output value defined using a Runtime Expression or a Selector Object. The name MUST use keys that match the regular expression: ^[a-zA-Z0-9_.-]+$.',
};

const RequestBody: NodeType = {
  ...Arazzo1Types.RequestBody,
  properties: {
    ...Arazzo1Types.RequestBody.properties,
    // A request body can be any literal value, so only an object that Respect evaluates as a
    // Selector Object is read as one.
    payload: (value: unknown) => (isSelectorObject(value) ? 'SelectorObject' : {}),
  },
};

const Replacement: NodeType = {
  ...Arazzo1Types.Replacement,
  properties: {
    ...Arazzo1Types.Replacement.properties,
    // The value can be a constant (including a plain object), a runtime expression,
    // or a Selector Object. Only validate it as a Selector Object when it carries the
    // selector-specific `selector` key; otherwise keep the permissive "any" behavior.
    value: (value: any) => (isPlainObject(value) && 'selector' in value ? 'SelectorObject' : {}),
    targetSelectorType: expressionTypeOrEnumResolver(
      ['jsonpath', 'xpath', 'jsonpointer'],
      'The type of selector used in the target field.'
    ),
  },
};

// action parameters are passed to the workflow that `workflowId` references
const requiredActionFields: NodeType['required'] = (value) =>
  value?.parameters === undefined ? ['type', 'name'] : ['type', 'name', 'workflowId'];

const SuccessActionObject: NodeType = {
  ...Arazzo1Types.SuccessActionObject,
  properties: {
    ...Arazzo1Types.SuccessActionObject.properties,
    parameters: 'ActionParameters',
  },
  required: requiredActionFields,
};

const FailureActionObject: NodeType = {
  ...Arazzo1Types.FailureActionObject,
  properties: {
    ...Arazzo1Types.FailureActionObject.properties,
    parameters: 'ActionParameters',
  },
  required: requiredActionFields,
};

export const Arazzo1_1Types: Record<string, NodeType> = {
  ...Arazzo1Types,
  Root,
  SourceDescriptions,
  AsyncAPISourceDescription,
  Parameter,
  ActionParameter,
  ActionParameters,
  Step,
  CriterionObject,
  JSONPathExpression,
  XPathExpression,
  JSONPointerExpression,
  ExpressionType,
  SelectorObject,
  Outputs,
  RequestBody,
  Replacement,
  SuccessActionObject,
  FailureActionObject,
};
