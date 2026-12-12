import type {
  ApiModel,
  SchemaModel,
} from "../../intermediate-representation/model.js";
import {
  discriminatorCases,
  schemaAtPointer,
  docText,
  enumValues,
  flattenAllOf,
  isNullable,
  unwrapNullable,
} from "../schema.js";

const STRING: SchemaModel = { kind: "scalar", scalar: "string" };

function model(schemas: Record<string, SchemaModel>): ApiModel {
  return {
    title: "t",
    version: "1",
    services: [],
    schemas: Object.entries(schemas).map(([name, schema]) => ({
      name,
      schema,
    })),
    securitySchemes: [],
  } as unknown as ApiModel;
}

describe("flattenAllOf", () => {
  it("merges intersection members across refs; later members win on property conflicts", () => {
    const collection: SchemaModel = {
      kind: "object",
      properties: [
        {
          name: "offset",
          schema: { kind: "scalar", scalar: "integer" },
          required: false,
        },
        { name: "kind", schema: STRING, required: false },
      ],
    };
    const listPage: SchemaModel = {
      kind: "intersection",
      members: [
        { kind: "ref", name: "Collection" },
        {
          kind: "object",
          properties: [
            {
              name: "items",
              schema: { kind: "array", items: STRING },
              required: true,
            },
            {
              name: "kind",
              schema: { kind: "literal", value: "list" },
              required: true,
            },
          ],
        },
      ],
    };
    const flat = flattenAllOf(listPage, model({ Collection: collection }))!;
    const names = flat.properties.map((property) => property.name);
    expect(names).toEqual(["offset", "kind", "items"]);
    const kind = flat.properties.find((property) => property.name === "kind")!;
    expect(kind.schema).toEqual({ kind: "literal", value: "list" });
    expect(kind.required).toBe(true);
  });

  it("reads an omit member as its base without the dropped keys", () => {
    const pet: SchemaModel = {
      kind: "object",
      properties: [
        { name: "id", schema: STRING, required: true },
        { name: "name", schema: STRING, required: true },
      ],
    };
    const body: SchemaModel = {
      kind: "intersection",
      members: [
        { kind: "omit", base: "Pet", keys: ["id"] },
        {
          kind: "object",
          properties: [{ name: "note", schema: STRING, required: true }],
        },
      ],
    };
    const flat = flattenAllOf(body, model({ Pet: pet }))!;
    expect(flat.properties.map((property) => property.name)).toEqual([
      "name",
      "note",
    ]);
  });

  it("flattens a plain object and nested intersections; bails to undefined on a scalar member", () => {
    const object: SchemaModel = { kind: "object", properties: [] };
    expect(flattenAllOf(object, model({}))).toEqual({
      properties: [],
      description: undefined,
    });
    const withScalar: SchemaModel = {
      kind: "intersection",
      members: [object, STRING],
    };
    expect(flattenAllOf(withScalar, model({}))).toBeUndefined();
    const nested: SchemaModel = {
      kind: "intersection",
      members: [{ kind: "intersection", members: [object] }],
    };
    expect(flattenAllOf(nested, model({}))).toEqual({
      properties: [],
      description: undefined,
    });
  });
});

describe("discriminatorCases", () => {
  it("returns the neutral dispatch table with each case schema resolved", () => {
    const cat: SchemaModel = { kind: "object", properties: [] };
    const union: SchemaModel = {
      kind: "union",
      members: [{ kind: "ref", name: "Cat" }],
      discriminator: {
        propertyName: "petType",
        mapping: [{ value: "cat", schemaName: "Cat" }],
      },
    };
    expect(discriminatorCases(union, model({ Cat: cat }))).toEqual({
      property: "petType",
      cases: [{ value: "cat", schemaName: "Cat", schema: cat }],
    });
    expect(
      discriminatorCases({ kind: "union", members: [] }, model({}))
    ).toBeUndefined();
  });
});

describe("nullability and enums", () => {
  it("detects and strips null union members", () => {
    const nullable: SchemaModel = {
      kind: "union",
      members: [STRING, { kind: "null" }],
    };
    expect(isNullable(nullable)).toBe(true);
    expect(unwrapNullable(nullable)).toEqual(STRING);
    expect(isNullable(STRING)).toBe(false);
    expect(unwrapNullable(STRING)).toBe(STRING);
  });

  it("extracts enum values with SCREAMING member-name suggestions", () => {
    const status: SchemaModel = {
      kind: "enum",
      values: ["in-progress", "done", 404],
      scalar: "string",
    };
    expect(enumValues(status)).toEqual({
      values: ["in-progress", "done", 404],
      scalar: "string",
      memberNames: ["IN_PROGRESS", "DONE", "VALUE_404"],
    });
    expect(enumValues(STRING)).toBeUndefined();
  });

  it("keeps every member name usable: negatives, decimals, folds, and the empty string", () => {
    // `VALUE_-1 = -1` is a SyntaxError in Python — the names must survive any value.
    const votes: SchemaModel = {
      kind: "enum",
      values: [-1, 1, 1.5, 15],
      scalar: "number",
    };
    expect(enumValues(votes)?.memberNames).toEqual([
      "VALUE_MINUS_1",
      "VALUE_1",
      "VALUE_1_5",
      "VALUE_15",
    ]);
    // Two values folding to one name stay distinct, and an empty value still gets a member.
    const folds: SchemaModel = {
      kind: "enum",
      values: ["a-b", "a b", ""],
      scalar: "string",
    };
    expect(enumValues(folds)?.memberNames).toEqual(["A_B", "A_B_2", "_"]);
  });
});

describe("docText", () => {
  it("normalizes a description into trimmed lines, dropping blank edges", () => {
    expect(docText("  First line.\r\n\r\nSecond.\n")).toEqual([
      "First line.",
      "",
      "Second.",
    ]);
    expect(docText(undefined)).toEqual([]);
  });
});

describe("schemaAtPointer", () => {
  it("walks object properties, arrays, records, and intersections through refs", () => {
    const order: SchemaModel = {
      kind: "object",
      properties: [{ name: "id", schema: STRING, required: true }],
    };
    const page: SchemaModel = {
      kind: "intersection",
      members: [
        {
          kind: "object",
          properties: [
            {
              name: "items",
              schema: { kind: "array", items: { kind: "ref", name: "Order" } },
              required: true,
            },
          ],
        },
      ],
    };
    const m = model({ Order: order, Page: page });
    expect(
      schemaAtPointer({ kind: "ref", name: "Page" }, "/items/0", m)
    ).toEqual(order);
    expect(schemaAtPointer(page, "/items", m)).toEqual({
      kind: "array",
      items: { kind: "ref", name: "Order" },
    });
    expect(schemaAtPointer(page, "/missing", m)).toBeUndefined();
    expect(schemaAtPointer(page, "items", m)).toBeUndefined();
    expect(schemaAtPointer(page, "", m)).toEqual(page);
  });

  it("steps through an omit member of an intersection into its base", () => {
    const order: SchemaModel = {
      kind: "object",
      properties: [{ name: "id", schema: STRING, required: true }],
    };
    const page: SchemaModel = {
      kind: "object",
      properties: [
        {
          name: "items",
          schema: { kind: "array", items: { kind: "ref", name: "Order" } },
          required: true,
        },
        { name: "secret", schema: STRING, required: false, writeOnly: true },
      ],
    };
    const response: SchemaModel = {
      kind: "intersection",
      members: [
        { kind: "omit", base: "Page", keys: ["secret"] },
        {
          kind: "object",
          properties: [{ name: "next", schema: STRING, required: false }],
        },
      ],
    };
    const apiModel = model({ Order: order, Page: page });
    expect(schemaAtPointer(response, "/items/0", apiModel)).toEqual(order);
    expect(schemaAtPointer(response, "/next", apiModel)).toEqual(STRING);
  });

  it("does not step into a key an omit dropped", () => {
    const page: SchemaModel = {
      kind: "object",
      properties: [
        { name: "secret", schema: STRING, required: false, writeOnly: true },
      ],
    };
    const response: SchemaModel = {
      kind: "omit",
      base: "Page",
      keys: ["secret"],
    };
    expect(
      schemaAtPointer(response, "/secret", model({ Page: page }))
    ).toBeUndefined();
  });
});
