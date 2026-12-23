---
'@redocly/respect-core': minor
'@redocly/cli': minor
---

Added support for the URL or the file path of an API description as a key in the `--server` option of the `respect` command.
Such an override applies to the API description in every Arazzo file of the run, also when a called workflow is in a file that names the API differently.
Added a warning for a `--server` override that matches no API description.
