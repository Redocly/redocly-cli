---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where a GraphQL schema was read as YAML when its URL had a query, for example `schema.graphql?ref=main`.
