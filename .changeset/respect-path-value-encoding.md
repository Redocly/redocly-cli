---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not percent-encode path parameter values, so a value with `/`, `?`, or `#` sent the request to a different path.
A path parameter with `allowReserved: true` in the OpenAPI description, or `x-allowReserved: true` in the Arazzo description, keeps its reserved characters, except `/`, `?`, and `#`.

**Note:** A path parameter value that is already percent-encoded, such as `a%2Fb`, is encoded again, so write it decoded, as `a/b`.
