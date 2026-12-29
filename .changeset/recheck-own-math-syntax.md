---
'@redocly/recheck': patch
---

Removed the `micromark-extension-math` dependency, which installed a version of `katex` that has a security advisory.
The `recheck` command reads math in Markdown as before.
