---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the generated Go client formatted numeric pagination cursors and multipart form fields `>= 1000000` in scientific notation (e.g. `1e+06`) instead of decimal form.
