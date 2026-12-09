---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not percent-encode path parameter values, so a value with `/`, `?`, or `#` sent the request to a different path.
To keep the reserved characters in a value, set `allowReserved: true` on the parameter in the OpenAPI description, or `x-allowReserved: true` in the Arazzo description.

**Note:** A path parameter value that is already percent-encoded, such as `a%2Fb`, is now encoded again, so write it decoded, as `a/b`.
