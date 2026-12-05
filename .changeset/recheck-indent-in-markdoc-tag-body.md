---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `ul-indent` and `heading-start-left` rules of the `recheck` command reported lists and headings in an indented Markdoc tag body, and `--fix` moved them out of the tag body.
