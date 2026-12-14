---
'@redocly/cli': patch
---

Fixed an issue where the `drift` and `proxy` commands reported a URL on `localhost` or a private host as not matching the `url` format.
The format accepts any URL with a host, as the lint rules and Respect do.
