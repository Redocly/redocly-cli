---
'@redocly/cli': patch
---

Fixed an issue where `split` broke references to a part of a component, such as `#/components/schemas/Order/properties/status`, or pointed them to another component.
