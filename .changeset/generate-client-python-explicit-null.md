---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `python` client of the `generate-client` command never sent `null` in a request body.
A required nullable field set to `None` is sent as `null`.
An optional nullable field defaults to `UNSET`, which leaves it out of the request, and `None` sends `null`.

**Note:** A nullable field that a response does not return is now `UNSET` instead of `None`.
`UNSET` is falsy, so check it with `if not value` or `isinstance(value, Unset)` instead of `value is None`.
