import { describe, expect, it } from "vitest";
import type { Field } from "./api/container";
import { evaluateRowCondition, isDisplayablePrimitive, parseValue } from "./genericPageHelpers";

const row = {
  _id: "r1", status: "active", count: 5, limit: 8, done: false, paid: true, empty: null,
  owner: { _id: "u1", name: "Ada" }, team: { id: 7 }, note: "a && b",
};

describe("row conditions", () => {
  it.each([
    ["count > 4", true], ["count > 5", false],
    ["count < 6", true], ["count < 5", false],
    ["count >= 5", true], ["count >= 6", false],
    ["count <= 5", true], ["count <= 4", false],
    ["count < limit", true],
    ["status = active", true], ["status == 'active'", true], ['status == "closed"', false],
    ["status != closed", true], ["status != active", false],
    ["paid = true", true], ["done = false", true],
    ["paid", true], ["done", false], ["!done", true], ["!paid", false],
  ])("evaluates %s as %s", (condition, expected) => {
    expect(evaluateRowCondition(row, condition)).toBe(expected);
  });

  it.each(["empty > 1", "empty < 1", "missing_value >= row(empty)", "row(missing) <= 3"])("never matches an ordered comparison with no value: %s", (condition) => {
    expect(evaluateRowCondition(row, condition)).toBe(false);
  });

  it.each(["", "   ", "> 5", "< 5", ">= 5", "<= 5", "= 5", "== 5", "!= 5"])("does not match an incomplete condition: '%s'", (condition) => {
    expect(evaluateRowCondition(row, condition)).toBe(false);
  });

  it("combines conditions with && binding tighter than ||", () => {
    expect(evaluateRowCondition(row, "done && paid || count = 5")).toBe(true);
    expect(evaluateRowCondition(row, "count = 5 && status = active")).toBe(true);
    expect(evaluateRowCondition(row, "count = 5 && status = closed")).toBe(false);
    expect(evaluateRowCondition(row, "done || status = closed")).toBe(false);
  });

  it("keeps logical operators inside quotes as text", () => {
    expect(evaluateRowCondition(row, "note == 'a && b'")).toBe(true);
    expect(evaluateRowCondition(row, 'note == "a || b"')).toBe(false);
  });

  it("compares populated references by their id", () => {
    expect(evaluateRowCondition(row, "row(owner) = u1")).toBe(true);
    expect(parseValue(row, "team")).toBe("7");
  });

  it("parses literals before falling back to row fields or plain text", () => {
    expect(parseValue(row, "")).toBe("");
    expect(parseValue(row, "12.5")).toBe(12.5);
    expect(parseValue(row, "false")).toBe(false);
    expect(parseValue(row, "'count'")).toBe("count");
    expect(parseValue(row, " count ")).toBe(5);
    expect(parseValue(row, "unknown")).toBe("unknown");
  });
});

describe("displayable field types", () => {
  const field = (type?: string) => ({ name: "value", type }) as unknown as Field;
  it.each(["string", "number", "int", "float", "date", "img", "stringArray", "string[]", "array<string>", "intArray", "int[]", "array<int>", "numberArray", "number[]", "array<number>"])("shows %s", (type) => {
    expect(isDisplayablePrimitive(field(type))).toBe(true);
  });
  it.each(["object", "customSchema", undefined])("hides %s", (type) => {
    expect(isDisplayablePrimitive(field(type))).toBe(false);
  });
});
