---
'@redocly/cli': patch
---

Fixed an issue where the anonymous ID changed after the operating system cleaned the temporary folder.
The ID is now stored in the `~/.redocly/anonymous-id` file.
