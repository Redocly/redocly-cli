---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect could not resolve a Reusable Object that referenced a component whose name contains a dot, such as `$components.parameters.page.size`.
