---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Removed support for the deprecated `theme` option in the `apis` and `env` sections of `redocly.yaml`.

**Warning:** `check-config` now fails when one of these sections contains `theme`.
Move the options under `theme` one level up.
