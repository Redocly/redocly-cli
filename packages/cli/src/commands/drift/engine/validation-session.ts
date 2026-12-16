import { getAjvDialect, isPlainObject, logger } from '@redocly/openapi-core';
import { randomUUID } from 'node:crypto';

import { matchOperation } from '../openapi/matcher.js';
import { loadRules } from '../rules/registry.js';
import type {
  CoverageSummary,
  Finding,
  FindingPreview,
  FindingRecord,
  FindingSeverity,
  MatchMode,
  NormalizedExchange,
  OpenApiIndex,
  RuleContext,
  TrafficRule,
  RunSummary,
} from '../types/index.js';
import { createProblemKey } from '../utils/finding-groups.js';
import { parseHeaderIgnoreList, type HeaderIgnoreList } from '../utils/http.js';
import { parseCookies } from '../utils/parameters.js';
import { normalizeServerPrefix, resolvePathForServer } from '../utils/server.js';
import { CoverageCollector } from './coverage-collector.js';
import { SchemaValidator } from './schema-validator.js';

const DEFAULT_FINDINGS_PREVIEW_LIMIT = 10;

const SEVERITY_RANK: Record<FindingSeverity, number> = {
  info: 0,
  warning: 1,
  error: 2,
};

interface CounterState {
  totalExchanges: number;
  documentedExchanges: number;
  undocumentedExchanges: number;
  skippedExchanges: number;
  hostCompatibleExchanges: number;
  findingsBySeverity: RunSummary['findingsBySeverity'];
  findingsByRule: Record<string, number>;
}

function createInitialCounters(): CounterState {
  return {
    totalExchanges: 0,
    documentedExchanges: 0,
    undocumentedExchanges: 0,
    skippedExchanges: 0,
    hostCompatibleExchanges: 0,
    findingsBySeverity: {
      info: 0,
      warning: 0,
      error: 0,
    },
    findingsByRule: {},
  };
}

function accumulateFinding(counters: CounterState, finding: Finding): void {
  counters.findingsBySeverity[finding.severity] += 1;
  counters.findingsByRule[finding.ruleId] = (counters.findingsByRule[finding.ruleId] ?? 0) + 1;
}

function toFindingRecord(finding: Finding, exchange: NormalizedExchange): FindingRecord {
  return {
    ...finding,
    id: randomUUID(),
    method: exchange.request.method,
    url: exchange.request.url,
    path: exchange.request.path,
    status: exchange.response?.status,
  };
}

function mapFindingToPreview(finding: Finding, exchange: NormalizedExchange): FindingPreview {
  return {
    exchangeIndex: finding.exchangeIndex,
    ruleId: finding.ruleId,
    severity: finding.severity,
    category: finding.category,
    message: finding.message,
    occurrences: 1,
    operationId: finding.operationId,
    specSource: finding.specSource,
    target: finding.target,
    schemaPath: finding.schemaPath,
    dataPath: finding.dataPath,
    details: finding.details,
    method: exchange.request.method,
    url: exchange.request.url,
    path: exchange.request.path,
    status: exchange.response?.status,
  };
}

function ensureOperationContextInFinding(
  finding: Finding,
  matchedOperation: RuleContext['matchedOperation']
): void {
  if (!matchedOperation) {
    return;
  }

  if (!finding.operationId) {
    finding.operationId = matchedOperation.operation.operationId;
  }

  if (!finding.specSource) {
    finding.specSource = matchedOperation.operation.specSource;
  }

  const existingDetails = finding.details ?? {};
  if (!isPlainObject(existingDetails)) {
    finding.details = {
      operationPathTemplate: matchedOperation.operation.pathTemplate,
    };
    return;
  }

  if (typeof existingDetails.operationPathTemplate !== 'string') {
    existingDetails.operationPathTemplate = matchedOperation.operation.pathTemplate;
  }

  finding.details = existingDetails;
}

function collectSpecServerHosts(openApiIndex: OpenApiIndex): {
  specServerHosts: Set<string>;
  hasHostlessSpecServer: boolean;
} {
  const specServerHosts = new Set<string>();
  let hasHostlessSpecServer = false;

  for (const operations of openApiIndex.operationsByMethod.values()) {
    for (const operation of operations) {
      for (const server of operation.servers) {
        if (server.host) {
          specServerHosts.add(server.host);
        } else {
          hasHostlessSpecServer = true;
        }
      }
    }
  }

  return { specServerHosts, hasHostlessSpecServer };
}

async function executeRules(rules: TrafficRule[], context: RuleContext): Promise<Finding[]> {
  const findings: Finding[] = [];

  for (const rule of rules) {
    try {
      const ruleFindings = await rule.analyze(context);
      if (ruleFindings.length > 0) {
        findings.push(...ruleFindings);
      }
    } catch (error) {
      logger.warn(`Rule "${rule.id}" failed to execute: ${(error as Error).message}\n`);
    }
  }

  return findings;
}

export interface RunnerResult {
  runId: string;
  summary: RunSummary;
  findings: FindingRecord[];
  coverage?: CoverageSummary;
}

export interface ValidationSessionOptions {
  openApiIndex: OpenApiIndex;
  matchMode: MatchMode;
  ignoreCookies?: boolean;
  /** Header names/prefixes (e.g. `x-consumer-*`) to skip in undocumented-header checks. */
  ignoreHeaders?: string[];
  previewFindingsLimit?: number;
  activeRules?: string[];
  /**
   * Server the traffic was captured against. When set, only requests under it
   * are validated (others are skipped) and paths are matched relative to it
   * instead of the spec servers.
   */
  server?: string;
  /** Findings below this severity are discarded. */
  minSeverity?: FindingSeverity;
  /** Track which documented operations, parameters, properties, and responses the traffic exercised. */
  coverage?: boolean;
}

/**
 * Stateful validation engine shared by the batch `drift` runner and the live
 * `proxy` server: each exchange is matched to a documented operation, run
 * through the configured rules, and accumulated entirely in memory so a report
 * can be rendered without a database.
 */
export class ValidationSession {
  private readonly runId = randomUUID();
  private readonly previewLimit: number;
  private readonly rules: TrafficRule[];
  private readonly schemaValidators = {
    '2020': {
      exact: new SchemaValidator('2020'),
      coercing: new SchemaValidator('2020', { coerceTypes: true }),
    },
    draft4: {
      exact: new SchemaValidator('draft4'),
      coercing: new SchemaValidator('draft4', { coerceTypes: true }),
    },
  };
  private readonly options: ValidationSessionOptions;
  private readonly coverage: CoverageCollector | undefined;

  private readonly counters = createInitialCounters();
  private readonly findings: FindingRecord[] = [];
  private readonly previewFindings: FindingPreview[] = [];
  private readonly problemGroupsByRule: Record<string, number> = {};
  private readonly problemKeyStats = new Map<
    string,
    { occurrences: number; previewIndex: number | null }
  >();
  private totalProblemGroups = 0;

  private readonly server: string | undefined;
  private readonly ignoreHeaders: HeaderIgnoreList | undefined;
  private readonly minSeverityRank: number;
  private readonly specServerHosts: Set<string>;
  private readonly hasHostlessSpecServer: boolean;

  private constructor(options: ValidationSessionOptions, rules: TrafficRule[]) {
    this.options = options;
    this.rules = rules;
    this.server = normalizeServerPrefix(options.server);
    this.ignoreHeaders = options.ignoreHeaders
      ? parseHeaderIgnoreList(options.ignoreHeaders)
      : undefined;
    const { specServerHosts, hasHostlessSpecServer } = collectSpecServerHosts(options.openApiIndex);
    this.specServerHosts = specServerHosts;
    this.hasHostlessSpecServer = hasHostlessSpecServer;
    this.minSeverityRank = SEVERITY_RANK[options.minSeverity ?? 'info'];
    this.previewLimit =
      options.previewFindingsLimit && options.previewFindingsLimit > 0
        ? options.previewFindingsLimit
        : DEFAULT_FINDINGS_PREVIEW_LIMIT;
    this.coverage = options.coverage
      ? new CoverageCollector({
          openApiIndex: options.openApiIndex,
          ignoreCookies: options.ignoreCookies ?? false,
        })
      : undefined;
  }

  static create(options: ValidationSessionOptions): ValidationSession {
    if (options.openApiIndex.loadedOperations === 0) {
      throw new Error('No OpenAPI operations available to validate traffic against.');
    }

    return new ValidationSession(options, loadRules(options.activeRules));
  }

  /**
   * Validate a single exchange and return the finding records produced for it,
   * so callers (e.g. the proxy) can surface findings live as they arrive.
   */
  async process(exchange: NormalizedExchange): Promise<FindingRecord[]> {
    this.counters.totalExchanges += 1;
    const cookies = parseCookies(exchange.request.headers.cookie);

    let relativePathOverride: string | undefined;
    if (this.server !== undefined) {
      relativePathOverride = resolvePathForServer(exchange.request, this.server);
      if (relativePathOverride === undefined) {
        this.counters.skippedExchanges += 1;
        this.coverage?.record(exchange, null, cookies);
        return [];
      }
    }

    const hostCompatible = this.isHostCompatible(exchange.request.host);
    if (hostCompatible) {
      this.counters.hostCompatibleExchanges += 1;
    }

    const matchedOperation = matchOperation(
      this.options.openApiIndex,
      exchange,
      this.options.matchMode,
      relativePathOverride
    );
    if (matchedOperation) {
      this.counters.documentedExchanges += 1;
    } else {
      this.counters.undocumentedExchanges += 1;
    }
    this.coverage?.record(exchange, matchedOperation, cookies);

    // Only a matched operation has schemas to check, in the dialect of its OpenAPI version.
    const schemaValidators =
      this.schemaValidators[
        matchedOperation ? getAjvDialect(matchedOperation.operation.specVersion) : '2020'
      ];
    const exchangeFindings = await executeRules(this.rules, {
      exchange,
      matchedOperation,
      matchMode: this.options.matchMode,
      hostCompatibleWithSpecServers: relativePathOverride !== undefined || hostCompatible,
      ignoreCookies: this.options.ignoreCookies ?? false,
      ignoreHeaders: this.ignoreHeaders,
      cookies,
      validateSchema: (schema, value, options) =>
        schemaValidators[options?.coerce ? 'coercing' : 'exact'].validate(
          schema,
          value,
          options?.target
        ),
    });

    const records: FindingRecord[] = [];
    for (const finding of exchangeFindings) {
      if (SEVERITY_RANK[finding.severity] < this.minSeverityRank) {
        continue;
      }

      ensureOperationContextInFinding(finding, matchedOperation);
      const record = toFindingRecord(finding, exchange);
      this.findings.push(record);
      records.push(record);
      accumulateFinding(this.counters, finding);

      const problemKey = createProblemKey({
        ruleId: finding.ruleId,
        severity: finding.severity,
        message: finding.message,
        operationId: finding.operationId,
        path: exchange.request.path,
        target: finding.target,
        schemaPath: finding.schemaPath,
      });

      const existingProblem = this.problemKeyStats.get(problemKey);
      if (existingProblem) {
        existingProblem.occurrences += 1;
        if (existingProblem.previewIndex !== null) {
          this.previewFindings[existingProblem.previewIndex].occurrences =
            existingProblem.occurrences;
        }
        continue;
      }

      this.totalProblemGroups += 1;
      this.problemGroupsByRule[finding.ruleId] =
        (this.problemGroupsByRule[finding.ruleId] ?? 0) + 1;

      if (this.previewFindings.length < this.previewLimit) {
        const previewIndex = this.previewFindings.length;
        this.previewFindings.push(mapFindingToPreview(finding, exchange));
        this.problemKeyStats.set(problemKey, { occurrences: 1, previewIndex });
        continue;
      }

      this.problemKeyStats.set(problemKey, { occurrences: 1, previewIndex: null });
    }

    return records;
  }

  private isHostCompatible(requestHost: string | undefined): boolean {
    return (
      !requestHost ||
      this.hasHostlessSpecServer ||
      this.specServerHosts.has(requestHost.toLowerCase())
    );
  }

  finalize(): RunnerResult {
    const summary: RunSummary = {
      runId: this.runId,
      totalExchanges: this.counters.totalExchanges,
      documentedExchanges: this.counters.documentedExchanges,
      undocumentedExchanges: this.counters.undocumentedExchanges,
      skippedExchanges: this.counters.skippedExchanges,
      hostCompatibleExchanges: this.counters.hostCompatibleExchanges,
      findingsBySeverity: this.counters.findingsBySeverity,
      findingsByRule: this.counters.findingsByRule,
      problemGroupsByRule: this.problemGroupsByRule,
      totalProblemGroups: this.totalProblemGroups,
      previewFindings: this.previewFindings,
      previewLimit: this.previewLimit,
      previewTruncated: this.totalProblemGroups > this.previewFindings.length,
    };

    return {
      runId: this.runId,
      summary,
      findings: this.findings,
      coverage: this.coverage?.finalize(),
    };
  }
}
