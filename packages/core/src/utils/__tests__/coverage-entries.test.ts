import {
  addCoverageEntry,
  getCoverageTotals,
  markCoverageEntry,
  type CoverageEntries,
} from '../coverage-entries.js';

describe('coverage entries', () => {
  it('keeps the first definition of an item and counts the covered items of every kind', () => {
    const entries: CoverageEntries = new Map();
    addCoverageEntry(entries, { kind: 'operation' });
    const header = addCoverageEntry(entries, {
      kind: 'parameter',
      in: 'header',
      name: 'X-Request-Id',
    });
    // header names are case-insensitive, so this is the same parameter
    const sameHeader = addCoverageEntry(entries, {
      kind: 'parameter',
      in: 'header',
      name: 'x-request-id',
    });
    addCoverageEntry(entries, { kind: 'parameter', in: 'query', name: 'limit' });
    addCoverageEntry(entries, { kind: 'response', status: '200' });
    addCoverageEntry(entries, {
      kind: 'property',
      target: 'response',
      status: '200',
      path: 'items[].name',
    });

    markCoverageEntry(entries, { kind: 'operation' });
    markCoverageEntry(entries, { kind: 'parameter', in: 'header', name: 'x-request-id' });
    // the operation does not document this response, so it is not counted
    markCoverageEntry(entries, { kind: 'response', status: '404' });

    expect(header?.covered).toBe(true);
    expect(sameHeader).toBeUndefined();
    expect(getCoverageTotals([entries])).toEqual({
      operations: { covered: 1, total: 1 },
      parameters: { covered: 1, total: 2 },
      properties: { covered: 0, total: 1 },
      responses: { covered: 0, total: 1 },
    });
  });
});
