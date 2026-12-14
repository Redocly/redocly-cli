---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Changed the order in which the `generate-client` command lists the operations of one path.
The operations follow the order of the Path Item fields: `get`, `put`, `post`, `delete`, `options`, `head`, `patch`.
The operations follow the order of the Path Item fields: `get`, `put`, `post`, `delete`, `options`, `head`, `patch`.
