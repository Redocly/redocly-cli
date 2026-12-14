---
'@redocly/cli': patch
---

Fixed an issue where the `drift` and `proxy` commands printed an `unknown format ... ignored in schema` line for every schema with a format that the schema check does not know, such as `ulid`.
