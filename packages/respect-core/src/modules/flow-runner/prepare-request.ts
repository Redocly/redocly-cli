import {
  isPlainObject,
  type ExtendedSecurity,
  type LoggerInterface,
  type Oas3MediaType,
  type Oas3Parameter,
  type Oas3SecurityScheme,
} from '@redocly/openapi-core';

import {
  type TestContext,
  type Step,
  type Parameter,
  type PublicStep,
  type OperationMethod,
  type RuntimeExpressionContext,
} from '../../types.js';
import { isJSON } from '../../utils/is-json.js';
import { getMediaType, isFormUrlencoded, isJsonContentType } from '../../utils/url-encoding.js';
import {
  createFormData,
  parseRequestBody,
  resolveReusableComponentItem,
  resolvePath,
  isParameterWithIn,
  handlePayloadReplacements,
  type ParameterWithIn,
} from '../context-parser/index.js';
import {
  getOperationFromDescriptionBySource,
  getRequestBodySchema,
  getRequestDataFromOpenApi,
  type OperationDetails,
} from '../description-parser/index.js';
import {
  evaluateJsonText,
  evaluateRuntimeExpressionPayload,
  isPureRuntimeExpression,
} from '../runtime-expressions/index.js';
import { createRuntimeExpressionCtx, collectSecretValues } from './context/index.js';
import { getServerUrl } from './get-server-url.js';
import {
  resolveXSecurityParameters,
  type DigestCredentials,
} from './resolve-x-security-parameters.js';

export type RequestData = {
  serverUrl?: {
    url: string;
    // todo: support variables
  };
  path: string;
  method: OperationMethod;
  parameters: ParameterWithIn[];
  // the media type the API description gives to the `querystring` parameter of the operation
  querystringMediaType?: string;
  requestBody: any;
  // The JSON text that a step gives as its payload, evaluated. It is sent in place of the encoded `requestBody`.
  requestBodyText?: string;
  openapiOperation?: OperationDetails & { securitySchemes?: Record<string, Oas3SecurityScheme> };
  digestCredentials?: DigestCredentials;
};

export async function prepareRequest(
  ctx: TestContext,
  step: Step,
  workflowName: string
): Promise<RequestData> {
  const { stepId, operationId, operationPath, 'x-operation': xOperation } = step;

  const activeWorkflow = ctx.workflows.find((workflow) => workflow.workflowId === workflowName);
  const workflowLevelParameters = (activeWorkflow && activeWorkflow.parameters) || [];

  const openapiOperation = xOperation
    ? undefined
    : getOperationFromDescriptionBySource(
        {
          operationId,
          operationPath,
        },
        ctx
      );

  let path = '';
  let method;

  const serverUrl: { url: string; parameters?: ParameterWithIn[] } | undefined = getServerUrl({
    ctx,
    descriptionName: openapiOperation?.descriptionName,
    openapiOperation,
    xOperation,
  });

  if (xOperation) {
    method = xOperation.method;
  } else if (openapiOperation) {
    path = openapiOperation?.path;
    method = openapiOperation?.method;
  } else {
    // this should never happen, making typescript happy
    throw new Error('No operation found');
  }

  if (!serverUrl && !path.includes('http')) {
    throw new Error('No servers found in API description');
  }
  if (!method) {
    throw new Error('"method" is required to make a request');
  }

  const requestDataFromOpenAPI =
    openapiOperation && getRequestDataFromOpenApi(openapiOperation, ctx.options.logger);

  const {
    payload: stepRequestBodyPayload,
    // encoding: stepRequestBodyEncoding,
    contentType: stepRequestBodyContentType,
    replacements,
  } = await parseRequestBody(step['requestBody'], ctx, requestDataFromOpenAPI?.contentType);

  const requestBody =
    stepRequestBodyPayload !== undefined
      ? stepRequestBodyPayload
      : requestDataFromOpenAPI?.requestBody;
  const contentType = stepRequestBodyContentType || requestDataFromOpenAPI?.contentType;
  // if step.parameters is defined, we do not auto-populate parameters from the openapi operation
  const generatedParameters = step.parameters ? [] : requestDataFromOpenAPI?.parameters || [];
  // An operation-level parameter overrides the path item parameter with the same name and location.
  const operationParameters: Oas3Parameter[] = [
    ...(openapiOperation?.parameters || []),
    ...(openapiOperation?.pathParameters || []),
  ].filter(
    (parameter, index, allParameters) =>
      allParameters.findIndex(
        ({ name, in: location }) => name === parameter.name && location === parameter.in
      ) === index
  );
  const parameters = joinParameters(
    // order is important here, the last one wins
    isPlainObject(requestBody) || Array.isArray(requestBody)
      ? [{ in: 'header', name: 'content-type', value: 'application/json' }]
      : [],
    serverUrl?.parameters || [],
    requestDataFromOpenAPI?.contentTypeParameters || [],
    generatedParameters,
    resolveParameters(workflowLevelParameters, ctx, operationParameters),
    stepRequestBodyContentType
      ? [{ in: 'header', name: 'content-type', value: stepRequestBodyContentType }]
      : [],
    resolveParameters(step.parameters || [], ctx, operationParameters)
  );

  // save local $steps context before evaluating runtime expressions
  if (!ctx.$steps[stepId]) {
    ctx.$steps[stepId] = {} as PublicStep;
  }
  // save local $workflows context
  if (!ctx.$workflows[workflowName].steps[stepId]) {
    ctx.$workflows[workflowName].steps[stepId] = {} as PublicStep;
  }
  // Supporting temporal extension of query method https://httpwg.org/http-extensions/draft-ietf-httpbis-safe-method-w-body.html
  if (method?.toLowerCase() === 'x-query') {
    method = 'query' as const;
  }

  ctx.$workflows[workflowName].steps[stepId].request = {
    body: requestBody,
    header: groupParametersValuesByName(parameters, 'header'),
    path: groupParametersValuesByName(parameters, 'path'),
    query: groupParametersValuesByName(parameters, 'query'),
    url: serverUrl?.url && path ? `${serverUrl?.url}${path}` : serverUrl?.url,
    method,
  };

  const expressionContext = createRuntimeExpressionCtx({
    ctx,
    workflowId: workflowName,
    step,
  });

  const workflowLevelXSecurityParameters = activeWorkflow?.['x-security'] || [];

  const { parameters: xSecurityParameters, digestCredentials } = await resolveXSecurityParameters({
    ctx,
    runtimeContext: expressionContext,
    step,
    operation: openapiOperation as OperationDetails & {
      securitySchemes: Record<string, Oas3SecurityScheme>;
    },
    // A relative `tokenUrl` is resolved against the server URL, so its variables are set first.
    serverUrl: resolvePath(
      serverUrl?.url,
      evaluateRuntimeExpressionPayload({
        payload: groupParametersValuesByName(parameters, 'path'),
        context: expressionContext,
        logger: ctx.options.logger,
      })
    ),
    workflowLevelXSecurityParameters: workflowLevelXSecurityParameters as ExtendedSecurity[],
  });

  const evaluatedParameters = dropGeneratedQueryConflicts(
    joinParameters(parameters, xSecurityParameters),
    generatedParameters
  )
    // Digest sets its own Authorization header after the challenge
    .filter(
      (parameter) =>
        !digestCredentials ||
        parameter.in !== 'header' ||
        parameter.name.toLowerCase() !== 'authorization'
    )
    .map((parameter) => {
      return {
        ...parameter,
        value: evaluateRuntimeExpressionPayload({
          payload: parameter.value,
          context: expressionContext,
          logger: ctx.options.logger,
        }),
      };
    });

  validateQuerystringParameter(evaluatedParameters, stepId);

  const [querystringMediaType, querystringMediaTypeObject] =
    Object.entries(
      operationParameters.find((parameter) => parameter.in === 'querystring')?.content || {}
    )[0] || [];
  collectQuerystringSecrets(
    ctx,
    evaluatedParameters,
    querystringMediaType,
    querystringMediaTypeObject
  );

  collectParameterSecrets(ctx, operationParameters, evaluatedParameters);

  const evaluatedHeaders = groupParametersValuesByName(evaluatedParameters, 'header');
  // The request is sent with the content type of this header, so it decides how the body is encoded.
  const { body: evaluatedBody, text: jsonText } = evaluateRequestBody({
    payload: requestBody,
    stepPayload: stepRequestBodyPayload,
    contentType,
    sentContentType: String(evaluatedHeaders['content-type']),
    context: expressionContext,
    logger: ctx.options.logger,
  });
  let requestBodyText = jsonText;

  if (replacements && (isPlainObject(evaluatedBody) || Array.isArray(evaluatedBody))) {
    handlePayloadReplacements({
      payload: evaluatedBody,
      replacements,
      expressionContext,
      logger: ctx.options.logger,
    });
    // The replacements change the value and not the text, so the value is sent.
    requestBodyText = undefined;
  }

  if (contentType && openapiOperation?.requestBody) {
    const requestBodySchema = getRequestBodySchema(contentType, openapiOperation);
    const bodyWithSecrets = jsonText === undefined ? requestBody : evaluatedBody;
    if (isPlainObject(bodyWithSecrets) || Array.isArray(bodyWithSecrets)) {
      collectSecretValues(ctx, requestBodySchema, bodyWithSecrets);
    }
  }

  // set evaluated values to the context
  ctx.$workflows[workflowName].steps[stepId].request = {
    body: evaluatedBody,
    header: evaluatedHeaders,
    path: groupParametersValuesByName(evaluatedParameters, 'path'),
    query: groupParametersValuesByName(evaluatedParameters, 'query'),
    url: serverUrl?.url && path ? `${serverUrl?.url}${path}` : serverUrl?.url,
    method,
  };

  return {
    serverUrl,
    path,
    method,
    parameters: extractCookieParametersFromHeaderParameters(evaluatedParameters),
    querystringMediaType,
    requestBody: evaluatedBody,
    requestBodyText,
    openapiOperation,
    digestCredentials,
  };
}

function joinParameters(...parameters: ParameterWithIn[][]): ParameterWithIn[] {
  const parametersWithNames = parameters.flat().filter((param) => 'name' in param);

  const parameterMap = parametersWithNames.reduce(
    (map, param) => {
      const key = `${param.name}:${param.in}`;
      map[key] = param;
      return map;
    },
    {} as { [key: string]: ParameterWithIn }
  );

  return Object.values(parameterMap);
}

// A request has one query string, so the query and querystring parameters generated
// from the API description give way to the ones the Arazzo description sets.
function dropGeneratedQueryConflicts(
  parameters: ParameterWithIn[],
  generatedParameters: ParameterWithIn[]
): ParameterWithIn[] {
  const explicitLocations = new Set(
    parameters
      .filter((parameter) => !generatedParameters.includes(parameter))
      .map((parameter) => parameter.in)
  );
  const hasExplicitQuery = explicitLocations.has('query');
  const hasExplicitQuerystring = explicitLocations.has('querystring');

  return parameters.filter(
    (parameter) =>
      !generatedParameters.includes(parameter) ||
      !(
        (parameter.in === 'querystring' && (hasExplicitQuery || hasExplicitQuerystring)) ||
        (parameter.in === 'query' && hasExplicitQuerystring)
      )
  );
}

// Header names are case-insensitive, so a header value is grouped and found by its lowercase name.
function collectParameterSecrets(
  ctx: TestContext,
  describedParameters: Oas3Parameter[],
  parameters: ParameterWithIn[]
) {
  for (const { schema, name, in: location } of describedParameters) {
    if (location) {
      collectSecretValues(ctx, schema, groupParametersValuesByName(parameters, location), [
        location === 'header' ? name.toLowerCase() : name,
      ]);
    }
  }
}

// Password fields of a described query string are secrets, the same as password query parameters.
function collectQuerystringSecrets(
  ctx: TestContext,
  parameters: ParameterWithIn[],
  mediaType?: string,
  mediaTypeObject?: Oas3MediaType
) {
  const querystring = parameters.find((parameter) => parameter.in === 'querystring')?.value;

  if (typeof querystring !== 'string' || !mediaType) {
    return;
  }
  if (isFormUrlencoded(mediaType)) {
    const schema = mediaTypeObject?.schema;
    const properties =
      isPlainObject(schema) && isPlainObject(schema.properties) ? schema.properties : {};

    // Every name-value pair is checked on its own: an array property repeats its name
    // for each item, and an object is serialized as JSON.
    for (const pair of querystring.split('&')) {
      const [[name, value] = []] = new URLSearchParams(pair);
      if (name === undefined || value === undefined) {
        continue;
      }

      const propertySchema = properties[name];
      const parsedValue = isJSON(value) ? JSON.parse(value) : value;

      collectSecretValues(
        ctx,
        {
          type: 'object',
          properties: {
            [name]:
              isPlainObject(propertySchema) && isPlainObject(propertySchema.items)
                ? propertySchema.items
                : propertySchema,
          },
        },
        { [name]: isPlainObject(parsedValue) ? parsedValue : value }
      );

      // The query string is sent and logged as written, so the secret is masked in that form too.
      if (ctx.secretsSet.has(value)) {
        ctx.secretsSet.add(pair.slice(pair.indexOf('=') + 1));
      }
    }
  } else if (isJSON(querystring)) {
    collectSecretValues(ctx, mediaTypeObject?.schema, JSON.parse(querystring));
  }
}

// A querystring parameter is the whole query string, so a request takes only one and no query parameters.
function validateQuerystringParameter(parameters: ParameterWithIn[], stepId: string) {
  const querystringParameters = parameters.filter((parameter) => parameter.in === 'querystring');
  const [querystringParameter] = querystringParameters;

  if (!querystringParameter) {
    return;
  }
  if (querystringParameters.length > 1) {
    throw new Error(
      `A request accepts only one "querystring" parameter, but step ${stepId} has ${querystringParameters.length}: ${querystringParameters
        .map((parameter) => parameter.name)
        .join(', ')}.`
    );
  }
  if (parameters.some((parameter) => parameter.in === 'query')) {
    throw new Error(
      `The "querystring" parameter ${querystringParameter.name} of step ${stepId} cannot be combined with "query" parameters, because it sets the whole query string.`
    );
  }
  if (typeof querystringParameter.value !== 'string') {
    throw new Error(
      `The value of the "querystring" parameter ${querystringParameter.name} of step ${stepId} must be a string with the whole query string.`
    );
  }
}

function groupParametersValuesByName(
  parameters: ParameterWithIn[],
  inValue: ParameterWithIn['in']
): Record<string, string | number | boolean> {
  return parameters.reduce(
    (acc, param) => {
      if (param.in === inValue && 'name' in param) {
        acc[param.in === 'header' ? param.name.toLowerCase() : param.name] = param.value;
      }
      return acc;
    },
    {} as Record<string, string | number | boolean>
  );
}

// A multipart payload is evaluated as data and then encoded, so the form holds the evaluated values.
// Only an object becomes a form: no payload sends no body, and any other payload is sent as it is.
function evaluateMultipartPayload(
  payload: unknown,
  context: RuntimeExpressionContext,
  logger: LoggerInterface
): unknown {
  const evaluatedPayload = evaluateRuntimeExpressionPayload({ payload, context, logger });

  return isPlainObject(evaluatedPayload) ? createFormData(evaluatedPayload) : evaluatedPayload;
}

// Evaluates the request body by the content type that the request is sent with.
// A step payload that is written as the text of a JSON object or array, and not as one expression,
// gets JSON escapes for the values in its strings when that content type is a JSON media type.
// For `application/json` and `+json`, the body is then the value of the text, and `text` is what the request
// sends, so a number keeps all its digits. Other JSON text, such as JSON Lines, stays text.
function evaluateRequestBody({
  payload,
  stepPayload,
  contentType,
  sentContentType,
  context,
  logger,
}: {
  payload: unknown;
  stepPayload: unknown;
  contentType?: string;
  sentContentType: string;
  context: RuntimeExpressionContext;
  logger: LoggerInterface;
}): { body: unknown; text?: string } {
  const sentMediaType = getMediaType(sentContentType);

  if (
    typeof stepPayload === 'string' &&
    /^\s*[[{]/.test(stepPayload) &&
    !isPureRuntimeExpression(stepPayload) &&
    sentMediaType.includes('json')
  ) {
    const text = evaluateJsonText(stepPayload, context, logger);

    if (!isJsonContentType(sentMediaType)) {
      return { body: text };
    } else if (isJSON(text)) {
      return { body: JSON.parse(text), text };
    }
  }

  return {
    body: sentContentType.includes('multipart/form-data')
      ? evaluateMultipartPayload(payload, context, logger)
      : evaluateRuntimeExpressionPayload({ payload, context, contentType, logger }),
  };
}

function resolveParameters(
  parameters: Parameter[],
  ctx: TestContext,
  operationParameters: Oas3Parameter[]
): ParameterWithIn[] {
  return parameters
    .map((parameter) => {
      const resolvedParameter = resolveReusableComponentItem(parameter, ctx);
      if (!isParameterWithIn(resolvedParameter)) {
        return undefined;
      }
      const xAllowReserved = (resolvedParameter as Record<string, unknown>)['x-allowReserved'];
      // The API description says how to serialize the value, and `x-allowReserved` overrides it.
      const allowReserved =
        typeof xAllowReserved === 'boolean'
          ? xAllowReserved
          : operationParameters.find(
              ({ name, in: location }) =>
                name === resolvedParameter.name && location === resolvedParameter.in
            )?.allowReserved;
      return allowReserved === undefined
        ? resolvedParameter
        : { ...resolvedParameter, allowReserved };
    })
    .filter((parameter) => parameter !== undefined);
}

function extractCookieParametersFromHeaderParameters(
  parameters: ParameterWithIn[]
): ParameterWithIn[] {
  const result = [];
  for (const parameter of parameters) {
    if (parameter.in === 'header' && parameter.name.toLowerCase() === 'cookie') {
      const cookieParameters = String(parameter.value)
        .split(';')
        .map((cookie) => {
          const [key, ...valueParts] = cookie.split('=');
          return { name: key.trim(), value: valueParts.join('=').trim(), in: 'cookie' as const };
        })
        .filter(({ name }) => name);
      result.push(...cookieParameters);
    } else {
      result.push(parameter);
    }
  }

  return result;
}
