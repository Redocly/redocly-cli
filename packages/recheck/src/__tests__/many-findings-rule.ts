import { scopeRules } from '../rules/registry.js';
import type { Problem } from '../types/index.js';

// Registers the test-only assertion `test-many-findings`. It reports 130,000 findings, each at
// its own column: a spread of that many items into `push` exceeds the call stack.
export function registerManyFindingsRule(): void {
  scopeRules['test-many-findings'] = {
    id: 'test-many-findings',
    fixable: false,
    async execute(rule, file) {
      const problems: Problem[] = [];
      for (let column = 1; column <= 130_000; column++) {
        problems.push({
          file,
          line: 1,
          column,
          text: '',
          match: '',
          ruleName: rule.name,
          severity: rule.severity,
          message: rule.message ?? '',
        });
      }
      return problems;
    },
  };
}
