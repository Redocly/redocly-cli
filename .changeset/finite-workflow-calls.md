---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect ran out of memory when workflows called each other without end.
Respect fails the step that repeats the call, and a failure action that restarts a workflow no longer continues the run past `--max-steps`.
