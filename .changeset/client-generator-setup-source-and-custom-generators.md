---
'@redocly/client-generator': minor
---

Changed `generateClient` to take the text of the setup module and the custom generators themselves instead of their paths.

**Note:** Pass the text of the setup module as `setupSource` instead of `setup`.
Import a custom generator and pass it in `customGenerators`, because `generators` accepts only names.
The `client.setup` option of `redocly.yaml` and the `--setup` option take a path, as before.
