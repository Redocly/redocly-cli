# Lint output comparison

Compares the output of `lint` and `recheck` of two CLI builds.
`lint` runs on the Rebilly, GitHub, and Okta API descriptions.
`recheck` runs on the descriptions of the same APIs, and on the `docs` folder of the checkout that runs the script.
Both builds read the same input, so a difference comes from the CLI.
`run.sh` pins every spec to a commit.

## In CI

The [lint output workflow](../../.github/workflows/lint-output.yaml) runs on every pull request to `main` and posts the result as a comment.
The base is the first parent of the merge commit, and the check fails when the output differs.
If the pull request changes the output on purpose, add the `intended-lint-change` label.
The check still fails when a lint run fails.

## Read the report

The table has one row per rule that differs and one column per cell.
`+40/-30/~5` means 40 added, 30 removed, and 5 changed problems.
`(new)` and `(removed)` mark a rule that reports problems in one build only, for example a renamed rule.

## Run it locally

`run.sh` needs `git`, `curl`, and `pnpm` 11 or newer.
Run `npm run compile` in both checkouts first.

```bash
bash tests/lint-output/run.sh <other-checkout>/packages/cli/lib/index.js tests/lint-output/out/base
bash tests/lint-output/run.sh packages/cli/lib/index.js tests/lint-output/out/head
node tests/lint-output/compare.mjs tests/lint-output/out/base tests/lint-output/out/head tests/lint-output/out/report.md
```

## Add a spec

Add a download step and a `run_cell` line in `run.sh`.
The cell name has the form `<input>.<config>`.
A `recheck` cell reads its config from `recheck-configs/`.
