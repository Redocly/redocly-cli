---
'@redocly/openapi-core': patch
---

Fixed the `CustomFunction` type of plugin assertion functions: the third argument is the context object with `baseLocation` and `rawValue`, not a location.
