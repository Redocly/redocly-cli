#!/bin/bash

set -eo pipefail # Fail on script errors

make_hyperfine_command() {
  local cli_command="$1"
  local filename="$2"
  local extra_options="$3"
  local commands=""
  for dep in $deps; do
    commands+="'node node_modules/$dep/bin/cli.js $cli_command' "
  done
  local hyperfine_command="hyperfine --warmup 2 ${commands% } --export-markdown $filename.md --export-json $filename.json"
  if [ -n "$extra_options" ]; then
    hyperfine_command+=" $extra_options"
  fi
  echo "REDOCLY_SUPPRESS_NOTIFICATIONS=true REDOCLY_SUPPRESS_UPDATE_NOTICE=true $hyperfine_command"
}

# Clone the repo with test openapi files:
git clone https://github.com/Rebilly/api-definitions.git
cd api-definitions && pnpm install && cd ..

# Read tested package names
deps=$(jq -r '.dependencies | keys[]' package.json)

# Build benchmark commands for each test script
bundle_command=$(make_hyperfine_command "bundle all@latest --config=api-definitions/redocly.yaml" benchmark_bundle)
lint_command=$(make_hyperfine_command "lint all@latest --config=api-definitions/redocly.yaml --generate-ignore-file" benchmark_lint)
check_config_command=$(make_hyperfine_command "check-config --config=api-definitions/redocly.yaml --lint-config=warn" benchmark_check-config)
recheck_docs_command=$(make_hyperfine_command "recheck ../../docs --config=../../docs/redocly.yaml" benchmark_recheck-docs)
# The Rebilly descriptions have findings, so recheck exits with code 1.
recheck_apis_command=$(make_hyperfine_command "recheck api-definitions/openapi/openapi.yaml --config=../../docs/redocly.yaml" benchmark_recheck-apis "--ignore-failure=1")

# Put the commands into the corresponding script entries of package.json:
updated_package_json=$(
  jq ".scripts.\"test:bundle\" = \"$bundle_command\" | .scripts.\"test:lint\" = \"$lint_command\" | .scripts.\"test:check-config\" = \"$check_config_command\" | .scripts.\"test:recheck-docs\" = \"$recheck_docs_command\" | .scripts.\"test:recheck-apis\" = \"$recheck_apis_command\"" package.json
)
printf '%s\n' "$updated_package_json" > package.json
