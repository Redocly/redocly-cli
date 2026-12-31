---
'@redocly/cli': patch
---

Fixed an issue where `split` stopped with an error on a schema that has a `discriminator` but no `properties`.
