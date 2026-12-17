---
'@redocly/cli': minor
---

Added support for gRPC descriptions (`.proto` files) to the `build-docs` command.
Without `--title`, the title of a gRPC or GraphQL page now comes from `info.title` in the `grpc` or `graphql` options.
