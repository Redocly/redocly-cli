---
'@redocly/cli': patch
---

Fixed an issue where commands processed the API descriptions that a glob matches in no fixed order. They are now sorted by path.
