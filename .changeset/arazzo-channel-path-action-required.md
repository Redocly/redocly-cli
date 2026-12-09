---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report a step of an Arazzo 1.1 description that had a `channelPath` and no `action`.
