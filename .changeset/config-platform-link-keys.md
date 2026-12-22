---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` and `check-config` reported `platform.organizationId` and `platform.projectId` in `redocly.yaml` as unexpected properties.
