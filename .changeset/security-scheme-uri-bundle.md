---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle` kept the URI of a security scheme in a security requirement of an OpenAPI 3.2 description unchanged, so the URI did not point to the scheme in the bundled file, and `--remove-unused-components` removed the scheme.
`bundle` replaces the URI with the name of the bundled security scheme.
When the security scheme is in another file and contains a `$ref`, `bundle` keeps the URI and reports a warning.
