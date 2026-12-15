---
'@redocly/cli': patch
---

Fixed an issue where the `drift` and `proxy` commands reported `Schema compilation failed` instead of checking the value when a schema had a mistake in a keyword that the check does not use, such as `examples` written as a map.
