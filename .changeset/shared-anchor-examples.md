---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples reported `Example validation errored` when two schemas of one file had a `$ref` to the same `$anchor`.

**Warning:** When two schemas of one file hold an `$anchor` with the same name and have no `$id`, the rules that check examples now use the last of them for every `$ref` to that name.
To keep them apart, give each schema an `$id`, or rename one `$anchor`.
