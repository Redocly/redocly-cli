import { isPlainObject } from '@redocly/openapi-core';
import { AsyncLocalStorage } from 'node:async_hooks';
import { inspect } from 'node:util';

import type { GenerateClientFinding, GenerateClientFindingKind } from './types.js';

// The findings of the run in progress. They come from deep in the pipeline, so the list
// travels with the async context instead of through every call.
const runFindings = new AsyncLocalStorage<GenerateClientFinding[]>();

/**
 * Runs `run` and returns its result together with every finding reported during it.
 * `generateClient` returns its own findings. A direct call of `collectGeneratedFiles`
 * reports them only inside `run`.
 */
export async function collectFindings<Result>(
  run: () => Result | Promise<Result>
): Promise<{ result: Result; findings: GenerateClientFinding[] }> {
  const findings: GenerateClientFinding[] = [];

  const result = await runFindings.run(findings, run);

  return { result, findings };
}

// A record, so the type checker reports a kind that is missing here.
const FINDING_KINDS: Record<GenerateClientFindingKind, true> = {
  'operation-skipped': true,
  'name-changed': true,
  'option-ignored': true,
  'generator-replaced': true,
  'description-ignored': true,
  'undocumented-header': true,
  'browser-unsupported': true,
  'command-shadowed': true,
};

/**
 * Adds the finding to the findings of the run in progress.
 * Throws on a value without the documented shape: a custom generator can pass anything.
 */
export function reportFinding(finding: GenerateClientFinding): void {
  if (!isFinding(finding)) {
    throw new Error(
      `invalid finding ${inspect(finding)}: a finding is { kind, message, operations }, with a known kind and the operation IDs as strings.`
    );
  }
  // A custom generator can pass more keys, and the result holds only the documented ones.
  const { kind, message, operations } = finding;
  runFindings.getStore()?.push({ kind, message, operations });
}

function isFinding(value: unknown): value is GenerateClientFinding {
  if (!isPlainObject(value)) {
    return false;
  }
  const { kind, message, operations } = value;
  if (typeof kind !== 'string' || !Object.hasOwn(FINDING_KINDS, kind)) {
    return false;
  }
  return (
    typeof message === 'string' &&
    Array.isArray(operations) &&
    operations.every((operation) => typeof operation === 'string')
  );
}
