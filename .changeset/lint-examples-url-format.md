---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples, such as `no-invalid-media-type-examples`, and the `schema` assertion of configurable rules reported a URL on `localhost` or a private host as not matching the `url` format.
The format accepts any URL with a host, as the schema check in Respect does.
