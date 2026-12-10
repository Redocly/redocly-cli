import {
  addCoverageEntry,
  getCoverageTotals,
  getSchemaPropertyPaths,
  getValuePropertyPaths,
  isPlainObject,
  isPropertyExcludedFromTarget,
  markCoverageEntry,
  type CoverageEntries,
} from '@redocly/openapi-core';

import type {
  CoverageOperationReport,
  CoverageSummary,
  MatchedOperation,
  NormalizedExchange,
  OpenApiIndex,
  OpenApiOperation,
} from '../types/index.js';
import { isJsonMime, pickSchemaByMime } from '../utils/http.js';
import { resolveResponseKey } from '../utils/openapi.js';
import { getActualParameterValue } from '../utils/parameters.js';

interface OperationCoverageState {
  operation: OpenApiOperation;
  entries: CoverageEntries;
}

interface CoverageCollectorOptions {
  openApiIndex: OpenApiIndex;
  ignoreCookies: boolean;
}

function createOperationState(
  operation: OpenApiOperation,
  ignoreCookies: boolean
): OperationCoverageState {
  const entries: CoverageEntries = new Map();
  addCoverageEntry(entries, { kind: 'operation' });

  for (const parameter of operation.requestParameters) {
    if (ignoreCookies && parameter.in === 'cookie') {
      continue;
    }

    const formKeyNames = [...(parameter.formSchema?.properties ?? [])]
      .filter(([, propertySchema]) => !isPropertyExcludedFromTarget(propertySchema, 'request'))
      .map(([key]) => `${parameter.name}.${key}`);

    for (const name of formKeyNames.length > 0 ? formKeyNames : [parameter.name]) {
      addCoverageEntry(entries, { kind: 'parameter', name, in: parameter.in });
    }
  }

  for (const [mime, schema] of Object.entries(operation.requestBodyContent)) {
    if (isJsonMime(mime)) {
      for (const path of getSchemaPropertyPaths(schema, 'request')) {
        addCoverageEntry(entries, { kind: 'property', target: 'request', path });
      }
    }
  }

  for (const status of operation.responseStatuses) {
    addCoverageEntry(entries, { kind: 'response', status });
    for (const [mime, schema] of Object.entries(operation.responseBodyContent[status] ?? {})) {
      if (isJsonMime(mime)) {
        for (const path of getSchemaPropertyPaths(schema, 'response')) {
          addCoverageEntry(entries, { kind: 'property', target: 'response', status, path });
        }
      }
    }
  }

  return { operation, entries };
}

function hasJsonBody(exchange: NormalizedExchange): boolean {
  return exchange.request.bodyJson !== undefined || exchange.response?.bodyJson !== undefined;
}

function toOperationReport(state: OperationCoverageState): CoverageOperationReport {
  const report: CoverageOperationReport = {
    method: state.operation.method.toUpperCase(),
    path: state.operation.pathTemplate,
    operationId: state.operation.operationId,
    missing: [],
    covered: [],
  };
  for (const entry of state.entries.values()) {
    (entry.covered ? report.covered : report.missing).push(entry.item);
  }
  return report;
}

/**
 * Accumulates which documented operations, parameters, JSON body properties,
 * and response codes the processed exchanges exercised.
 */
export class CoverageCollector {
  private readonly states = new Map<OpenApiOperation, OperationCoverageState>();
  private readonly exchanges = { total: 0, matched: 0, withBody: 0 };

  constructor(options: CoverageCollectorOptions) {
    for (const operations of options.openApiIndex.operationsByMethod.values()) {
      for (const operation of operations) {
        this.states.set(operation, createOperationState(operation, options.ignoreCookies));
      }
    }
  }

  record(
    exchange: NormalizedExchange,
    matchedOperation: MatchedOperation | null,
    cookies: Record<string, string>
  ): void {
    this.exchanges.total += 1;
    if (!matchedOperation) {
      return;
    }
    const state = this.states.get(matchedOperation.operation);
    if (!state) {
      return;
    }
    this.exchanges.matched += 1;
    if (hasJsonBody(exchange)) {
      this.exchanges.withBody += 1;
    }

    const { operation, pathParams } = matchedOperation;
    const { entries } = state;

    markCoverageEntry(entries, { kind: 'operation' });

    for (const parameter of operation.requestParameters) {
      const actualValue = getActualParameterValue(parameter, exchange.request, pathParams, cookies);
      if (actualValue === undefined) {
        continue;
      }
      markCoverageEntry(entries, { kind: 'parameter', name: parameter.name, in: parameter.in });
      if (parameter.formSchema && isPlainObject(actualValue)) {
        for (const key of Object.keys(actualValue)) {
          markCoverageEntry(entries, {
            kind: 'parameter',
            name: `${parameter.name}.${key}`,
            in: parameter.in,
          });
        }
      }
    }

    if (exchange.request.bodyJson !== undefined) {
      const requestSchema = pickSchemaByMime(
        operation.requestBodyContent,
        exchange.request.contentType
      );
      const { bodyJson } = exchange.request;
      for (const path of getValuePropertyPaths(bodyJson, requestSchema, 'request')) {
        markCoverageEntry(entries, { kind: 'property', target: 'request', path });
      }
    }

    const response = exchange.response;
    if (!response) {
      return;
    }

    const status = resolveResponseKey(response.status, operation.responseStatuses);
    if (status === undefined) {
      return;
    }
    markCoverageEntry(entries, { kind: 'response', status });

    if (response.bodyJson !== undefined) {
      const responseSchema = pickSchemaByMime(
        operation.responseBodyContent[status] ?? {},
        response.contentType
      );
      for (const path of getValuePropertyPaths(response.bodyJson, responseSchema, 'response')) {
        markCoverageEntry(entries, { kind: 'property', target: 'response', status, path });
      }
    }
  }

  finalize(): CoverageSummary {
    const states = Array.from(this.states.values()).sort(
      (left, right) =>
        left.operation.pathTemplate.localeCompare(right.operation.pathTemplate) ||
        left.operation.method.localeCompare(right.operation.method)
    );

    return {
      exchanges: this.exchanges,
      totals: getCoverageTotals(states.map(({ entries }) => entries)),
      operations: states.map(toOperationReport),
    };
  }
}
