import { describe, expect, it } from "vitest";
import type { Field } from "./api/container";
import { generateMockData, generateMockValue } from "./mockDataGenerator";

const field = (type: string | undefined, extra: object = {}) => ({ name: "price", type, ...extra }) as unknown as Field;

describe("preview data", () => {
  it.each([
    ["string", "price 3"], ["boolean", true], ["bool", true],
    ["image", "https://picsum.photos/seed/2/200/200"], ["img", "https://picsum.photos/seed/2/200/200"],
    ["objectId", "obj_price_3"], ["autoIncrementId", 3],
    ["objectIdArray", ["obj_price_2_1", "obj_price_2_2"]],
    ["string[]", ["price item 2_1", "price item 2_2"]], ["array<string>", ["price item 2_1", "price item 2_2"]],
    ["number[]", [20, 25]], ["array<number>", [20, 25]],
    ["int[]", [10, 11]], ["array<int>", [10, 11]],
    ["custom", "price value 3"], [undefined, "price value 3"],
  ])("matches the %s field type", (type, expected) => {
    expect(generateMockValue(field(type), 2)).toEqual(expected);
  });

  it.each(["number", "int", "integer"])("creates whole numbers for %s", (type) => {
    expect(Number.isInteger(generateMockValue(field(type), 1))).toBe(true);
  });

  it("creates parseable dates", () => {
    expect(Number.isNaN(Date.parse(String(generateMockValue(field("date"), 1))))).toBe(false);
  });

  it("cycles through allowed enum values regardless of type", () => {
    const status = field("string", { enumList: ["open", "closed"] });
    expect([0, 1, 2].map(index => generateMockValue(status, index))).toEqual(["open", "closed", "open"]);
  });

  it("gives each row its own id and leaves calculated and identity fields out", () => {
    const rows = generateMockData([
      field("string"), field("string", { name: "_id" }), field("string", { name: "id" }), field("number", { name: "total", equation: "a+b" }),
    ], 2);
    expect(rows).toEqual([{ _id: "mock_id_1", price: "price 1" }, { _id: "mock_id_2", price: "price 2" }]);
    expect(generateMockData([])).toHaveLength(10);
  });
});
