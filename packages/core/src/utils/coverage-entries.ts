import type { MessageTarget } from './to-ajv-schema.js';

export type CoverageItem =
  | { kind: 'operation' }
  | { kind: 'parameter'; name: string; in: 'path' | 'query' | 'querystring' | 'header' | 'cookie' }
  | { kind: 'response'; status: string }
  // the path is relative to the body, and `[]` marks the items of an array
  | { kind: 'property'; target: MessageTarget; status?: string; path: string };

export type CoverageCount = { covered: number; total: number };

export type CoverageTotals = {
  operations: CoverageCount;
  parameters: CoverageCount;
  properties: CoverageCount;
  responses: CoverageCount;
};

export interface CoverageEntry {
  item: CoverageItem;
  covered: boolean;
}

/** The documented items of one operation, each covered or not. */
export type CoverageEntries = Map<string, CoverageEntry>;

function entryKey(item: CoverageItem): string {
  switch (item.kind) {
    case 'operation':
      return 'operation';
    case 'parameter':
      // header names are case-insensitive
      return `parameter:${item.in}:${item.in === 'header' ? item.name.toLowerCase() : item.name}`;
    case 'response':
      return `response:${item.status}`;
    case 'property':
      return `property:${item.target}:${item.status ?? ''}:${item.path}`;
  }
}

/**
 * Adds a documented item as not covered.
 * Returns its entry, or nothing when the operation has the item already: the first definition is kept.
 */
export function addCoverageEntry(
  entries: CoverageEntries,
  item: CoverageItem
): CoverageEntry | undefined {
  const key = entryKey(item);
  if (entries.has(key)) {
    return undefined;
  }
  const entry = { item, covered: false };
  entries.set(key, entry);
  return entry;
}

/** Marks an item as covered, when the operation documents it. */
export function markCoverageEntry(entries: CoverageEntries, item: CoverageItem): void {
  const entry = entries.get(entryKey(item));
  if (entry) {
    entry.covered = true;
  }
}

/** Counts the covered and the documented items of every kind in the given operations. */
export function getCoverageTotals(operations: CoverageEntries[]): CoverageTotals {
  const totals = {
    operation: { covered: 0, total: 0 },
    parameter: { covered: 0, total: 0 },
    property: { covered: 0, total: 0 },
    response: { covered: 0, total: 0 },
  };
  for (const entries of operations) {
    for (const { item, covered } of entries.values()) {
      totals[item.kind].total += 1;
      if (covered) {
        totals[item.kind].covered += 1;
      }
    }
  }

  return {
    operations: totals.operation,
    parameters: totals.parameter,
    properties: totals.property,
    responses: totals.response,
  };
}
