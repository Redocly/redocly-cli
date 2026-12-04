---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `go` client of the `generate-client` command failed to compile when a path parameter shared its name with a package or a type the generated method uses, such as `url`, `strconv`, or `string`.
