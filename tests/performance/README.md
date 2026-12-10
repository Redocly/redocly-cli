# Historical versions benchmark

Automated benchmark testing that compares the performance of **Redocly CLI** versions. It runs in CI on pull requests.

## Adding a version after a release

After releasing a new version, add it to `_historicalVersions` in [package.json](./package.json) for historical reference; it is benchmarked only on opt-in runs (see [Which versions get benchmarked](#which-versions-get-benchmarked)).

## Which versions get benchmarked

Two version sets live in [package.json](./package.json):

- `dependencies` — benchmarked on **every** run. Kept minimal (`cli-latest` and `cli-next`) so regular PRs get a fast latest-vs-next comparison.
- `_historicalVersions` — the full historical matrix, benchmarked only on opt-in runs.

The [performance workflow](../../.github/workflows/performance.yaml) promotes `_historicalVersions` into `dependencies` (overwriting it) only on the release PR (`changeset-release/main`). This keeps the deep-dive across many versions off the normal PR path while leaving it a single label away.

## Recheck benchmark

The recheck benchmark has two runs, for the same versions as the other benchmarks: `recheck` on the repository `docs/` folder, and `recheck` on the Rebilly API description.
Both runs use `docs/redocly.yaml`.
Each run starts recheck 12 times for each version (2 warm-up runs and 10 measured runs), so the benchmark runs only on the release PR and on a PR that changes `packages/recheck` or `packages/cli/src/commands/recheck`.
The Rebilly description has findings, so the API run ignores exit code 1.

## Scripts

- `npm run make-test` — reads the `dependencies` keys and generates the `test:bundle` / `test:lint` / `test:check-config` / `test:recheck-docs` / `test:recheck-apis` hyperfine commands into `package.json` (overwriting the committed placeholders by design).
- `npm test` — runs the bundle, lint, and check-config benchmarks, exporting `benchmark_<op>.md` / `.json`.
- `npm run test:recheck` — runs the two recheck benchmarks, exporting `benchmark_recheck-docs.md` / `.json` and `benchmark_recheck-apis.md` / `.json`.
- `npm run chart` — renders the combined comparison chart (`benchmark_chart.md`) from the JSON exports. It adds the two recheck columns only when `benchmark_recheck-docs.json` exists.
