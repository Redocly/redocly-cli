---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Relative file paths in a config file included with `$ref` are now resolved from that file instead of from the root `redocly.yaml`.
This also applies to the file path options of Redocly projects, such as `page` in the navigation and `logo.image`, except `srcSet` and the `icon` of a navigation or breadcrumb item.
A product applies it once it loads the config with this version of `@redocly/openapi-core`.

**Note:** If a referenced config file is in another folder than the root `redocly.yaml`, rewrite its paths relative to that file.
Otherwise the files of `output`, `clientOutput` and `client.cliOutput` are written to another folder without an error.
