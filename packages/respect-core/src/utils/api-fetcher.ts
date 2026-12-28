import { isPlainObject } from '@redocly/openapi-core';
import { bgRed, inverse } from 'colorette';

import { UnexpectedError, StatusCodeError } from '../modules/checks/checks.js';
import { resolvePath } from '../modules/context-parser/index.js';
import {
  getResponseHeadersSchema,
  getResponseSchema,
} from '../modules/description-parser/index.js';
import { collectSecretValues, type RequestData } from '../modules/flow-runner/index.js';
import {
  getVerboseLogs,
  conditionallyMaskSecrets,
  findPotentiallySecretObjectFields,
} from '../modules/logger-output/index.js';
import {
  type OperationMethod,
  type VerboseLog,
  type TestContext,
  type ResponseContext,
  type Step,
} from '../types.js';
import { isBinaryContentType } from './binary-content-type-checker.js';
import { generateDigestAuthHeader } from './digest-auth/generate-digest-auth-header.js';
import { parseWwwAuthenticateHeader } from './digest-auth/parse-www-authenticate-header.js';
import { isEmpty } from './is-empty.js';
import { isJSON } from './is-json.js';
import {
  buildQueryString,
  encodeFormFields,
  encodePathValue,
  encodeQuerystring,
  getMediaType,
  isFormUrlencoded,
} from './url-encoding.js';

interface IFetcher {
  verboseLogs?: VerboseLog;
  verboseResponseLogs?: VerboseLog;
  fetch?: typeof fetch;
}

export function normalizeHeaders(headers: Record<string, string> | undefined) {
  if (!headers) {
    return {};
  }

  const headersToReturn: Record<string, string> = {};

  for (const key in headers) {
    const lowerCaseKey = key.toLowerCase();

    // Only add the first occurrence of any header (case-insensitive)
    if (!headersToReturn[lowerCaseKey]) {
      headersToReturn[lowerCaseKey] = headers[key];
    }
  }

  return headersToReturn;
}

export function isJsonContentType(contentType: string) {
  return /^application\/([a-z0-9.-]+\+)?json$/.test(contentType);
}

export function isXmlContentType(contentType: string) {
  return /^application\/([a-z.-]+\+)?xml$/.test(contentType);
}

export function trimTrailingSlash(str: string): string {
  return str.endsWith('/') ? str.slice(0, -1) : str;
}

export class ApiFetcher implements IFetcher {
  verboseLogs?: VerboseLog;
  verboseResponseLogs?: VerboseLog;
  fetch?: typeof fetch;

  constructor(params: IFetcher) {
    this.fetch = params.fetch || fetch;
  }

  initVerboseLogs = ({ headerParams, host, path, method, body }: VerboseLog) => {
    this.verboseLogs = getVerboseLogs({
      headerParams,
      host,
      path,
      method,
      body: body instanceof FormData || body instanceof File ? body : JSON.stringify(body),
    });
  };

  getVerboseLogs = () => {
    return this.verboseLogs;
  };

  updateVerboseLogs = (params: Partial<VerboseLog>) => {
    if (!this.verboseLogs) {
      throw new Error('Verbose logs not initialized');
    }
    this.verboseLogs = getVerboseLogs({
      ...this.verboseLogs,
      ...params,
    });
  };

  initVerboseResponseLogs = ({
    headerParams,
    host,
    path,
    method,
    body,
    statusCode,
    responseTime,
    responseSize,
  }: VerboseLog) => {
    this.verboseResponseLogs = getVerboseLogs({
      headerParams,
      host,
      path,
      method,
      body,
      statusCode,
      responseTime,
      responseSize,
    });
  };

  getVerboseResponseLogs = () => {
    return this.verboseResponseLogs;
  };

  clearVerboseResponseLogs = () => {
    this.verboseResponseLogs = undefined;
  };

  fetchResult = async ({
    ctx,
    step,
    requestData,
    workflowId,
  }: {
    ctx: TestContext;
    step: Step;
    requestData: RequestData;
    workflowId: string;
    // oxlint-disable-next-line sonarjs/cognitive-complexity
  }): Promise<ResponseContext | never> => {
    const {
      serverUrl,
      path,
      method,
      parameters,
      requestBody,
      openapiOperation,
      querystringMediaType,
      digestCredentials,
    } = requestData;
    if (!serverUrl?.url) {
      ctx.options.logger.error(bgRed(` No server url provided `));
      throw new Error('No server url provided');
    }

    const headers: Record<string, string> = {};
    const searchParams = [];
    const pathParams: Record<string, string | number | boolean> = {};
    const encodedPathParams: Record<string, string> = {};
    const cookies: Record<string, string> = {};

    for (const param of parameters) {
      switch (param.in) {
        case 'header':
          headers[param.name.toLowerCase()] = String(param.value);
          break;
        case 'query':
          searchParams.push({
            name: param.name,
            value: String(param.value),
            allowReserved: param.allowReserved,
          });
          break;
        case 'path':
          pathParams[param.name] = String(param.value);
          encodedPathParams[param.name] = encodePathValue(param.value, param.allowReserved);
          break;
        case 'cookie':
          cookies[param.name] = String(param.value);
          break;
      }
    }

    // prepareRequest lets through one querystring parameter at most, with a string value and no query parameters
    const querystring = parameters.find((parameter) => parameter.in === 'querystring')?.value;
    const queryString =
      typeof querystring === 'string'
        ? encodeQuerystring(querystring, querystringMediaType)
        : buildQueryString(searchParams);

    if ((isPlainObject(requestBody) || Array.isArray(requestBody)) && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }

    if (Object.keys(cookies).length) {
      headers['cookie'] = Object.entries(cookies)
        .map(([key, value]) => `${key}=${value}`)
        .join('; ');
    }

    const resolvedPath = resolvePath(path, encodedPathParams) || '';
    const pathWithSearchParams = `${resolvedPath}${queryString ? `?${queryString}` : ''}`;
    // A server variable holds a part of the URL, such as a host with a port, so it is not encoded.
    const resolvedServerUrl = resolvePath(serverUrl.url, pathParams) || '';
    const urlToFetch = `${trimTrailingSlash(resolvedServerUrl)}${pathWithSearchParams}`;

    if (urlToFetch.startsWith('/')) {
      ctx.options.logger.error(
        bgRed(` Wrong url: ${inverse(urlToFetch)} `) +
          ` Did you forget to provide a correct "serverUrl"?\n`
      );
    }

    const contentType = headers['content-type'] || '';
    if (requestBody && !contentType) {
      ctx.options.logger.error(
        bgRed(` Incorrect request `) +
          ` Please provide a correct "content-type" header or specify the "content-type" field in the test case itself. \n`
      );
    }

    let encodedBody;
    if (isFormUrlencoded(contentType)) {
      encodedBody = isPlainObject(requestBody)
        ? encodeFormFields(requestBody)
        : new URLSearchParams(requestBody).toString();
    } else if (isJsonContentType(getMediaType(contentType))) {
      // Text that holds a JSON object or array is the body itself, so it is sent as it is written.
      encodedBody =
        typeof requestBody === 'string' && /^\s*[[{]/.test(requestBody) && isJSON(requestBody)
          ? requestBody
          : JSON.stringify(requestBody);
    } else if (isXmlContentType(contentType)) {
      encodedBody = requestBody;
    } else if (contentType.includes('multipart/form-data')) {
      encodedBody = requestBody;
      // Ensure the content-type header is not set so the client can set it
      /**
       * https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest_API/Using_FormData_Objects#sending_files_using_a_formdata_object
       *
       * Warning: When using FormData to submit POST requests using XMLHttpRequest or the Fetch API with the multipart/form-data content type
       * (e.g., when uploading files and blobs to the server), do not explicitly set the Content-Type header on the request.
       * Doing so will prevent the browser from being able to set the Content-Type header with the boundary expression
       * it will use to delimit form fields in the request body.
       */
      delete headers['content-type'];
    } else if (contentType === 'application/octet-stream') {
      encodedBody = requestBody;
      if (requestBody instanceof File) {
        const fileName = requestBody.name;
        headers['content-disposition'] = `attachment; filename=${fileName}`;
      }
    } else {
      encodedBody = requestBody;
    }

    // Mask the secrets in the header params and the body
    const maskedHeaderParams = conditionallyMaskSecrets({
      value: headers,
      noSecretsMasking: ctx.noSecretsMasking,
      secretsSet: ctx.secretsSet,
    });
    let maskedBody;

    if (encodedBody instanceof FormData) {
      // Create a new FormData and copy entries, masking non-file fields
      const maskedFormData = new FormData();
      for (const [key, value] of encodedBody.entries()) {
        if (value instanceof File) {
          maskedFormData.append(key, value);
        } else {
          const maskedValue = conditionallyMaskSecrets({
            value: value,
            noSecretsMasking: ctx.noSecretsMasking,
            secretsSet: ctx.secretsSet,
          });
          maskedFormData.append(key, maskedValue);
        }
      }
      maskedBody = maskedFormData;
    } else if (isJsonContentType(getMediaType(contentType)) && encodedBody) {
      maskedBody = conditionallyMaskSecrets({
        value: JSON.parse(encodedBody),
        noSecretsMasking: ctx.noSecretsMasking,
        secretsSet: ctx.secretsSet,
      });
    } else if (typeof encodedBody === 'string') {
      maskedBody = conditionallyMaskSecrets({
        value: encodedBody,
        noSecretsMasking: ctx.noSecretsMasking,
        secretsSet: ctx.secretsSet,
      });
    } else {
      maskedBody = encodedBody;
    }
    const maskedPathParams = conditionallyMaskSecrets({
      value: pathWithSearchParams,
      noSecretsMasking: ctx.noSecretsMasking,
      secretsSet: ctx.secretsSet,
    });
    const maskedServerUrl = conditionallyMaskSecrets({
      value: resolvedServerUrl,
      noSecretsMasking: ctx.noSecretsMasking,
      secretsSet: ctx.secretsSet,
    });

    // Start of the verbose logs
    this.initVerboseLogs({
      headerParams: maskedHeaderParams,
      host: maskedServerUrl,
      method: method.toUpperCase() as OperationMethod,
      path: maskedPathParams || '',
      body: maskedBody,
    });

    const customFetch = ctx.options.fetch;
    const startTime = performance.now();

    let fetchResult;
    let responseBody;
    let responseTime;

    const fetchParams = {
      method: method.toUpperCase() as OperationMethod,
      headers,
      ...(!isEmpty(requestBody) && {
        body: encodedBody,
      }),
      redirect: 'follow' as const,
      signal: AbortSignal.timeout(ctx.options.maxFetchTimeout),
      // Required for application/octet-stream content type requests
      ...(headers['content-type'] === 'application/octet-stream' && {
        duplex: 'half',
      }),
    };

    step.requestSent = true;

    if (digestCredentials) {
      // FETCH WITH DIGEST AUTH
      // Digest auth perform two requests to establish the connection
      // We need to wait for the second request to complete before returning the response
      const first401Result = await customFetch(urlToFetch, fetchParams);
      const body401 = await first401Result.text();
      const wwwAuthenticateHeader = first401Result.headers.get('www-authenticate');

      if (first401Result.status !== 401) {
        this.initVerboseResponseLogs({
          body: body401,
          method,
          host: maskedServerUrl,
          path: pathWithSearchParams || '',
          statusCode: first401Result.status,
          responseTime: 0,
          responseSize: undefined,
        });
        throw new StatusCodeError(
          `Digest auth failed, expected 401 status code, but received ${first401Result.status} in the first response`
        );
      }

      if (!wwwAuthenticateHeader) {
        this.initVerboseResponseLogs({
          body: body401,
          method,
          host: maskedServerUrl,
          path: pathWithSearchParams || '',
          statusCode: first401Result.status,
          responseTime: 0,
          responseSize: undefined,
        });
        throw new UnexpectedError(
          'Digest auth failed, no www-authenticate header received in the first response'
        );
      }

      const { realm, nonce, opaque, qop, algorithm } =
        parseWwwAuthenticateHeader(wwwAuthenticateHeader);
      const { username, password } = digestCredentials;
      const uri = new URL(urlToFetch).pathname + new URL(urlToFetch).search;

      const digestAuthHeader = generateDigestAuthHeader({
        username,
        password,
        realm,
        nonce,
        opaque,
        qop,
        algorithm,
        uri,
        method: method.toUpperCase(),
        bodyContent: JSON.stringify(encodedBody) || '',
      });

      const updatedHeaders = {
        ...headers,
        authorization: digestAuthHeader,
      };

      // Update the request headers in the step
      const stepRequest = ctx.$workflows[workflowId].steps[step.stepId]?.request;
      if (stepRequest) {
        stepRequest.header = updatedHeaders;
      }

      this.updateVerboseLogs({
        headerParams: conditionallyMaskSecrets({
          value: updatedHeaders,
          noSecretsMasking: ctx.noSecretsMasking,
          secretsSet: ctx.secretsSet,
        }),
      });

      fetchResult = await customFetch(urlToFetch, {
        ...fetchParams,
        headers: updatedHeaders,
      });

      responseTime = Math.ceil(performance.now() - startTime);
    } else {
      // REGULAR FETCH
      fetchResult = await customFetch(urlToFetch, fetchParams);
      responseTime = Math.ceil(performance.now() - startTime);
    }

    if (!fetchResult) {
      throw new Error('Failed to fetch, no result received');
    }

    const contentTypeHeader = fetchResult.headers.get('content-type');
    const [responseContentType] = contentTypeHeader?.split(';') || ['application/json'];

    if (isBinaryContentType(responseContentType)) {
      responseBody = await fetchResult.arrayBuffer();
    } else {
      responseBody = await fetchResult.text();
    }
    const transformedBody = responseBody
      ? responseBody instanceof ArrayBuffer
        ? responseBody
        : isJsonContentType(responseContentType)
          ? JSON.parse(responseBody)
          : responseBody
      : {};
    const responseSchema = getResponseSchema({
      statusCode: fetchResult.status,
      contentType: contentTypeHeader ?? responseContentType,
      descriptionResponses: openapiOperation?.responses,
    });

    collectSecretValues(ctx, responseSchema, transformedBody);

    const responseHeadersSchema = getResponseHeadersSchema({
      statusCode: fetchResult.status,
      descriptionResponses: openapiOperation?.responses,
    });
    // Each `Set-Cookie` is its own entry, which `Object.fromEntries` would collapse to the last one.
    for (const [name, value] of fetchResult.headers?.entries() || []) {
      collectSecretValues(ctx, responseHeadersSchema, { [name]: value });

      // A later request sends the cookie back as its value alone, without the attributes.
      if (name === 'set-cookie' && ctx.secretsSet.has(value)) {
        const [cookie] = value.split(';');
        const separator = cookie.indexOf('=');
        const cookieValue = separator === -1 ? '' : cookie.slice(separator + 1).trim();
        if (cookieValue) ctx.secretsSet.add(cookieValue);
      }
    }

    const foundResponseBodySecrets = findPotentiallySecretObjectFields(transformedBody);
    for (const secretItem of foundResponseBodySecrets) {
      ctx.secretsSet.add(secretItem);
    }

    const maskedResponseBody = isJsonContentType(responseContentType)
      ? conditionallyMaskSecrets({
          value: transformedBody,
          noSecretsMasking: ctx.noSecretsMasking,
          secretsSet: ctx.secretsSet,
        })
      : transformedBody;

    const responseHeaders = Object.fromEntries(fetchResult.headers?.entries() || []);
    const foundResponseHeadersSecrets = findPotentiallySecretObjectFields(responseHeaders);

    for (const secretItem of foundResponseHeadersSecrets) {
      ctx.secretsSet.add(secretItem);
    }

    let responseSize: number | undefined;
    const contentLength = fetchResult.headers.get('content-length');

    if (contentLength && !isNaN(+contentLength)) {
      responseSize = +contentLength;
    } else {
      if (responseBody instanceof ArrayBuffer) {
        responseSize = responseBody.byteLength;
      } else if (typeof responseBody === 'string') {
        responseSize = new TextEncoder().encode(responseBody).length;
      } else {
        responseSize = undefined;
      }
    }

    this.initVerboseResponseLogs({
      body: isJsonContentType(responseContentType)
        ? JSON.stringify(maskedResponseBody)
        : maskedResponseBody,
      method,
      host: maskedServerUrl,
      path: pathWithSearchParams || '',
      statusCode: fetchResult.status,
      responseTime,
      headerParams: conditionallyMaskSecrets({
        value: responseHeaders,
        noSecretsMasking: ctx.noSecretsMasking,
        secretsSet: ctx.secretsSet,
      }),
      responseSize,
    });

    return {
      body: transformedBody,
      statusCode: fetchResult.status,
      time: responseTime,
      header: Object.fromEntries(fetchResult.headers?.entries() || []),
      contentType: responseContentType,
      requestUrl: urlToFetch,
      responseSize,
    };
  };
}
