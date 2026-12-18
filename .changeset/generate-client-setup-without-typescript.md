---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Removed the `typescript` peer dependency of `@redocly/client-generator`: the `--setup` option of the `generate-client` command no longer needs the `typescript` package.
A `--setup` file with a syntax error now fails with a message that names the position of the error.
