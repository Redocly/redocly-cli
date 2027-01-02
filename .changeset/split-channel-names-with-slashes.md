---
'@redocly/cli': patch
---

Fixed an issue where `split` left broken references in operations and components to AsyncAPI channels with a `/` in their names, such as `#/channels/orders~1created`.
