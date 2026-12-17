---
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command didn't find custom generators in packages installed in the project or at paths without a leading `./`.
