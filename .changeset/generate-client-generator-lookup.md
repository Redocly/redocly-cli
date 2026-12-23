---
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command didn't find custom generators in packages installed in the project or at paths without a leading `./`.

**Warning:** The command fails with the `No "exports" main defined` error for a generator package whose `exports` field has conditions, but no `default` or `require` condition.
To fix the error, add a `default` condition to the `exports` field, or list the generator by the path of its file.
