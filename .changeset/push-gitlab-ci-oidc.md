---
'@redocly/platform-integration': minor
'@redocly/cli': minor
---

Added support for pushing from a GitLab CI/CD job without an API key.
The `push` command exchanges the OIDC token in the `REDOCLY_ID_TOKEN` variable of the job for a short-lived credential.
