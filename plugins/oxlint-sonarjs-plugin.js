/**
 * The `cognitive-complexity` rule of `eslint-plugin-sonarjs`, the only rule of it that the
 * oxlint config uses. The plugin as a whole does not load next to TypeScript 7.
 * FIXME: load `eslint-plugin-sonarjs` directly in `.oxlintrc.json` when it supports TypeScript 7.
 */
import cognitiveComplexity from 'eslint-plugin-sonarjs/cjs/S3776/index.js';

export default {
  meta: {
    name: 'sonarjs',
  },
  rules: {
    'cognitive-complexity': cognitiveComplexity.rule,
  },
};
