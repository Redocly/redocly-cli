---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed how generated clients read Server-Sent Events with CRLF or CR line endings.
Python and Go clients now split the stream into separate events, and TypeScript clients no longer split an event at a single CRLF.
