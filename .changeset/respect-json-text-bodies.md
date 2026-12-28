---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect sent a request body of a JSON media type as one JSON string when the body is the text of a JSON object or array, such as `{"id": {$inputs.id}}`.
Respect now sends such text as it is written.
Fixed an issue where Respect inserted a value into a JSON string of a text body without JSON escapes, so a value with a quote made a JSON or JSON Lines body invalid.

**Warning:** A value with hand-written JSON escapes, such as `a\"b`, is now escaped again.
Remove the escapes from such values.
