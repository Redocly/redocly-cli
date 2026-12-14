---
'@redocly/cli': patch
---

Fixed an issue where the `drift` and `proxy` commands skipped the `schema-consistency` rule with the `compare is not a function` warning when a schema used `formatMinimum` or another format comparison keyword.
These keywords are ignored because they are not part of JSON Schema.
