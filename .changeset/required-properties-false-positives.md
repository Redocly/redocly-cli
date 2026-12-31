---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `no-required-schema-properties-undefined` rule reported a required property that an `allOf` sibling defined when the schema was listed in a `oneOf` or `anyOf`, a `required` list under `not`, and a `required` list of a property whose names an `allOf` item of the parent schema defined.
The rule now looks for a required property in the schema itself and in the schemas written around it, so the result no longer depends on the order of the schemas.

**Warning:** The rule now checks the target of a `$ref` on its own, so it reports a required property that only the schema with the `$ref` defines.
Define the property in the target schema, or move the `required` list to the schema that defines the property.
