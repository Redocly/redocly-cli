---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `lint` command reported an Arazzo source description without a `type`, and Respect didn't load it.
The Arazzo specification requires only the `name` and the `url`, so Respect reads a missing `type` from the file of the source description.
