---
'@redocly/cli': patch
'@redocly/recheck': patch
---

Fixed the `semantic-line-breaks` assertion in `recheck` rules so that it skips front matter: it no longer reports a front matter value with two sentences, and `--fix` no longer splits the value into lines that are not valid YAML.
