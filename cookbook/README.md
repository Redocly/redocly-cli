# Redocly CLI Cookbook

A community collection of rulesets, configuration, custom plugins and other additions for [Redocly CLI](https://github.com/Redocly/redocly-cli).
We know our users have some great tips, examples, and code to share, and this is the place to do just that.
We would love to have your [contributions](#contributing) here too!

> [!IMPORTANT]
> Redocly are the repository maintainers, but we can't thoroughly test everything here.
> Please browse, share, and use what you find at your own risk.

If you're new to Redocly CLI, start with the [documentation](https://redocly.com/docs/cli/) to get up and running, then come back here to pick out any elements you would like to re-use yourself.
To keep up with new developments, either subscribe to the project repository, or [sign up for the Redocly product newsletter](https://redocly.com/product-updates/).

## Usage

Use the content here as a starting point for your own work.

1. Take a look at what's available in each category, and pick any that you think apply to your situation.

2. Each section links to the documentation for that feature, in case you need an introduction or refresher.

3. Copy and paste the examples you want to use into your own setup, then edit them to fit your own needs.

If you come up with something new, please consider sharing it here by opening a pull request.

## Categories

### Rulesets

Combine existing [built-in rules](https://redocly.com/docs/cli/rules/built-in-rules/) or configurable rules in ways that serve a specific purpose, and make a [reusable ruleset](https://redocly.com/docs/cli/guides/configure-rules/#create-a-reusable-ruleset).

- [Spec-compliant ruleset](./rulesets/spec-compliant/) - built-in rules that keep a description close to the specification.
- [Spot common mistakes](./rulesets/common-mistakes/) - extends the spec-compliant ruleset with checks for common oversights.
- [Security ruleset](./rulesets/security/) - configurable rules that add some defensive checks to your description.

### Configurable rules

There are some fantastic examples of [configurable rules](https://redocly.com/docs/cli/rules/configurable-rules/) in the wild.
We hope the list here inspires you to share more of your own!

- [Ban certain words from descriptions](./configurable-rules/description-banned-words/)
- [Require `items` field for schemas of type `array`](./configurable-rules/required-items-for-array-schemas/)
- [Ensure sentence case in operation summaries](./configurable-rules/operation-summary-sentence-case/)
- [`POST` SHOULD define `requestBody` schema](./configurable-rules/operation-post-should-define-request-body/)
- [`GET` SHOULD NOT define `requestBody` schema](./configurable-rules/operation-get-should-not-define-requestBody/)
- [`DELETE` SHOULD NOT define `requestBody` schema](./configurable-rules/operation-delete-should-not-define-requestBody/)
- [Info section must have a description](./configurable-rules/info-description/)
- [No `<script>` tags in descriptions](./configurable-rules/no-script/)
- [No `properties` and `additionalProperties` in one schema](./configurable-rules/no-properties-and-additionalProperties/)
- [Paths should not match a pattern](./configurable-rules/path-excludes-pattern/)
- [API health check rules](./configurable-rules/api-health/) - check the `/health` endpoint, its media type, and its `status` property.
- [String schemas length defined](./configurable-rules/string-schemas-length-defined/) - require `minLength` and `maxLength` on string schemas.
- [JSON Schema misconfigurations](./configurable-rules/json-schema-misconfigurations/)
- [Azure APIM unsupported keywords](./configurable-rules/azure-apim-unsupported-keyword/) - catch OpenAPI usage that Azure APIM doesn't support or silently ignores.
- [Deprecation strategy response headers](./configurable-rules/operation-deprecated-response-headers/) - require `Deprecation`, `Sunset`, and `Link` headers, plus a `410` response, on deprecated operations.
- [`operation-operationId` variant that excludes `OPTIONS`](./configurable-rules/operation-operationId-exclude-OPTIONS/)

### Custom plugins

The [custom plugin](https://redocly.com/docs/cli/custom-plugins/) is the ultimate in extensibility, but it's an advanced feature.
Try these plugins for inspiration and to get you started.
Rather than including the whole plugin, there are also sections for individual rules and decorators further down.

- [Sorting plugin](./custom-plugins/sorting/) - rules to check sort order and decorators to transform an API description into the correct order.
  Includes sorting for tags, methods, properties and enum values.

#### Decorators (for custom plugins)

- [Tag sorting](./custom-plugin-decorators/tag-sorting/) - put your tags list in alphabetical order.
- [Substitute datetime placeholders in an API description](./custom-plugin-decorators/update-example-dates/) - update dates in examples to the current date.
- [OpenAI isConsequential](./custom-plugin-decorators/openai-is-consequential/) - add the `x-openai-isConsequential: true` specification extension to GET operations.
- [Remove extensions](./custom-plugin-decorators/remove-extensions/) - remove any given [OpenAPI Extensions](https://spec.openapis.org/oas/v3.1.0#specification-extensions) from an OpenAPI document.
- [Remove unused tags](./custom-plugin-decorators/remove-unused-tags/) - remove tags that are declared but not used by any operations.
- [Azure APIM](./custom-plugin-decorators/azure-apim/) - remove features unsupported by Azure APIM, such as examples.
- [Swap summary and description](./custom-plugin-decorators/swap-summary-description/) - swap the contents of summary and description fields if they are the wrong way round.
- [Apply root-level security](./custom-plugin-decorators/apply-root-security/) - re-apply root-level `security` to operations that lose it after `redocly join`.
- [Set servers URLs](./custom-plugin-decorators/set-servers-urls/) - set or overwrite the API `servers` URLs, even when the source description has none.
- [Inline images](./custom-plugin-decorators/inline-images/) - replace the image paths in descriptions with `data:` URIs, so the bundle needs no image files.
- [Prefix paths and operation IDs before `join`](./custom-plugin-decorators/prefix-paths-for-join/) - make the paths and the `operationId`s of each API description unique, so `redocly join` reports no conflicts.

#### Rules (for custom plugins)

- [Validate Markdown](./custom-plugin-rules/markdown-validator/) - check Markdown in description fields is valid.
- [Check code samples](./custom-plugin-rules/code-sample-checks/) - check that an expected list of code sample languages is present in `x-code-samples` for every operation.
- [Default is an enum](./custom-plugin-rules/default-enum-match/) - check that a schema's `default` is one of its `enum` values.

### Miscellaneous (including tips and tricks)

Share anything that didn't fit the existing categories here.

- [Script to re-order an API description](./miscellaneous/reorder-bundled-description-properties/) - put the top-level properties of a bundled description in a particular order.

## Contributing

Please share your best Redocly CLI usage with us!
Each item should be shared in its own pull request, following the existing directory structure and including a `README.md` in each folder.
Full instructions are in the [contributing guide](../CONTRIBUTING.md#contribute-to-the-cookbook).

## Requests

If there's something you think should be in the collection and it isn't, let us know!
Open an issue, and describe the problem you'd like to see solved with Redocly CLI.
We can't make promises, but we are pretty sure someone out there will know the answer.
