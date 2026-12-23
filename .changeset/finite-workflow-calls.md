---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect ran out of memory when workflows called each other without end.
A step that calls a workflow counts towards `--max-steps`, so such a run ends at the limit.

**Warning:** A run with steps that call workflows reaches the limit sooner.
If a run fails with `Max steps (2000) reached`, raise the limit with `--max-steps`.
