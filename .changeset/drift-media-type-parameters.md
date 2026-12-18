---
'@redocly/cli': patch
---

Fixed an issue where the `drift` and `proxy` commands didn't check a request or response body against its schema when the OpenAPI description declared the media type with a parameter, such as `application/json; charset=utf-8`.
For these media types, `drift --coverage` also didn't count the schema properties of the body as covered.
