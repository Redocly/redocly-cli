import type { OperationMetrics } from '../types.js';

/**
 * Builds a dependency graph from shared $ref usage across operations.
 * An edge from A to B means both A and B reference the same schema $ref.
 * The depth for each operation is the longest path from a root node (no incoming edges)
 * in the undirected "shared ref" graph.
 */
export function computeDependencyDepths(
  operations: Map<string, OperationMetrics>
): Map<string, number> {
  const refToOps = new Map<string, string[]>();

  for (const [opKey, metrics] of operations) {
    for (const ref of metrics.refsUsed) {
      const ops = refToOps.get(ref);
      if (ops) {
        ops.push(opKey);
      } else {
        refToOps.set(ref, [opKey]);
      }
    }
  }

  const depths = new Map<string, number>();

  for (const opKey of operations.keys()) {
    const depth = computeLongestBfsPath(opKey, operations, refToOps);
    depths.set(opKey, depth);
  }

  return depths;
}

// Steps through the shared refs instead of an edge for every pair of operations:
// a ref that thousands of operations share would otherwise add millions of edges.
function computeLongestBfsPath(
  start: string,
  operations: Map<string, OperationMetrics>,
  refToOps: Map<string, string[]>
): number {
  const visited = new Set<string>([start]);
  const visitedRefs = new Set<string>();
  let queue = [start];
  let depth = 0;

  while (queue.length > 0) {
    const next: string[] = [];
    for (const node of queue) {
      for (const ref of operations.get(node)!.refsUsed) {
        if (visitedRefs.has(ref)) continue;
        visitedRefs.add(ref);
        for (const neighbor of refToOps.get(ref)!) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            next.push(neighbor);
          }
        }
      }
    }
    if (next.length > 0) depth++;
    queue = next;
  }

  return depth;
}
