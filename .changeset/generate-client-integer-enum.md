---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command typed an `enum` of `type: integer` as a floating-point number in the `php`, `java`, `python`, and `go` clients.
The `php` and `java` clients generate a native enum for a schema in `components` that is an integer `enum`.
