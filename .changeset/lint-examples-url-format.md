---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples and the `schema` assertion reported a `url` value on `localhost` or a private host as invalid.
