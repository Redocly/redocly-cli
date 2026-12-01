---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect failed with `r.trim is not a function` when a bearer, OAuth2, or OpenID Connect token in `x-security` was written as a number.
