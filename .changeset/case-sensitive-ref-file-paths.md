---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Updated Redocly CLI to treat `$ref` file paths as case-sensitive on every operating system, as Linux does.
The same applies to the paths in `extends`, in `externalValue`, and in the `url` of an Arazzo source description.

**Warning:** A path whose letter case differs from the name on disk no longer resolves on macOS and Windows, and the message displays the name to use.
A configuration file named in another letter case, such as `Redocly.yaml`, is ignored with a warning.
Check the letter case of these paths, and name the configuration file `redocly.yaml`.
