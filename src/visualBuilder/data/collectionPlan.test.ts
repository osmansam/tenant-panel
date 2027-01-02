import { describe, expect, it } from "vitest";
import type { AutoTableCollectionSource, ComponentNode } from "../../visual-engine/model";
import { encodeFilterValue, planCollection, planDocumentCollections, schemasNeedingFieldTypes } from "./collectionPlan";

const types = { title: "string", kind: "enum", price: "float", stock: "int", day: "date", live: "bool", meta: "object" };
const source = (extra: object = {}) => ({ kind: "autotable-collection", schemaName: "product", limit: 10, ...extra }) as unknown as AutoTableCollectionSource;
const filter = (field: string, operator: string, value: unknown) => ({ field, operator, value });
const plan = (...filters: object[]) => planCollection(source({ filters }), types);
const reason = (result: ReturnType<typeof planCollection>) => result.ok ? "accepted" : result.reason;

describe("collection request planning", () => {
  it.each([
    [{ schemaName: "" }, /data source/], [{ limit: 0 }, /Limit/], [{ limit: 101 }, /Limit/], [{ limit: 1.5 }, /Limit/],
    [{ sort: [{ field: "title", direction: "asc" }, { field: "price", direction: "asc" }] }, /one sort field/],
    [{ sort: [{ field: "page", direction: "asc" }] }, /cannot be used as a sort/],
  ])("refuses an unsupported source %j", (extra, message) => {
    expect(reason(planCollection(source(extra)))).toMatch(message);
  });

  it.each([
    [filter("limit", "eq", "1"), /reserved/], [filter("owner.name", "eq", "a"), /nested/], [filter("unknown", "eq", "a"), /metadata/],
    [filter("title", "gt", "a"), /number or date/], [filter("title", "eq", null), /non-null/], [filter("price", "gte", [1]), /non-null/],
    [filter("title", "contains", "a"), /unsupported operator/],
    [filter("title", "eq", 4), /text value/], [filter("title", "eq", ""), /empty string/], [filter("title", "eq", "a,b"), /comma/],
    [filter("title", "eq", " a"), /whitespace/], [filter("title", "eq", "'a"), /quote/], [filter("title", "eq", "GTE-5"), /comparison operator/],
    [filter("day", "eq", "tomorrow"), /YYYY-MM-DD/], [filter("day", "eq", "2026-02-30"), /valid calendar date/],
    [filter("stock", "eq", 1.5), /whole number/], [filter("price", "eq", Infinity), /finite number/], [filter("live", "eq", "true"), /true or false/],
    [filter("meta", "eq", "a"), /cannot be filtered exactly/],
    [filter("day", "in", ["2026-01-01"]), /date lists/], [filter("kind", "in", []), /non-empty list/], [filter("kind", "in", "a"), /non-empty list/],
    [filter("kind", "in", ["a", null]), /null/], [filter("kind", "in", ["a", 1]), /mixes/], [filter("kind", "in", ["a", "b,c"]), /comma/],
  ])("refuses a filter the server would misread: %j", (entry, message) => {
    expect(reason(plan(entry))).toMatch(message);
  });

  it("accepts a bounded range and refuses empty, reversed or ambiguous ones", () => {
    expect(plan(filter("price", "gte", 1), filter("price", "lte", 1)).ok).toBe(true);
    expect(plan(filter("day", "gt", "2026-01-01"), filter("day", "lt", "2026-02-01")).ok).toBe(true);
    expect(reason(plan(filter("price", "gt", 1), filter("price", "lte", 1)))).toMatch(/empty or reversed/);
    expect(reason(plan(filter("price", "gte", 1), filter("price", "lt", 1)))).toMatch(/empty or reversed/);
    expect(reason(plan(filter("price", "gte", 9), filter("price", "lte", 1)))).toMatch(/empty or reversed/);
    expect(reason(plan(filter("price", "gt", 1), filter("price", "gte", 2)))).toMatch(/more than one filter/);
  });

  it("shares one request identity when only the filter order differs", () => {
    const filters = [filter("title", "eq", "Lamp"), filter("live", "eq", true), filter("price", "lte", 9), filter("price", "gte", 1)];
    const first = plan(...filters);
    const second = plan(...[...filters].reverse());
    if (!first.ok || !second.ok) throw new Error("Expected both plans to be accepted");
    expect(second.descriptor.key).toBe(first.descriptor.key);
    expect(first.descriptor.filters.map(item => `${item.field}:${item.operator}`)).toEqual(["live:eq", "price:gte", "price:lte", "title:eq"]);
  });

  it("encodes comparisons, exact dates, lists and plain values for the API", () => {
    const encode = (operator: string, value: unknown, type?: string) => encodeFilterValue(filter("f", operator, value) as never, type);
    expect(encode("gte", 5)).toBe("gte-5");
    expect(encode("eq", "2026-01-01", "date")).toBe("eq-2026-01-01");
    expect(encode("in", ["a", "b"])).toBe("a,b");
    expect(encode("eq", true, "bool")).toBe("true");
  });
});

describe("document planning", () => {
  const node = (value: object) => value as unknown as ComponentNode;
  const repeater = (id: string, children: object[] = [], extra: object = {}) => ({ id, type: "repeater", source: source(extra), children });

  it("deduplicates equal requests and refuses both levels of a nested repeater", () => {
    const root = node({ id: "root", type: "section", children: [
      repeater("a", [{ id: "t", type: "text" }]), repeater("b"),
      repeater("outer", [{ id: "box", type: "container", children: [repeater("inner")] }]),
    ] });
    const result = planDocumentCollections(root);
    expect(result.repeaters.map(item => [item.repeaterId, item.plan.ok])).toEqual([["a", true], ["b", true], ["outer", false], ["inner", false]]);
    expect(result.descriptors).toHaveLength(1);
  });

  it("asks for field metadata only for schemas that are filtered", () => {
    const filtered = { schemaName: "order", filters: [filter("stock", "eq", 1)] };
    const root = node({ id: "root", type: "section", children: [repeater("a"), repeater("b", [], filtered), repeater("c", [], filtered)] });
    expect(schemasNeedingFieldTypes(root)).toEqual(["order"]);
    const planned = planDocumentCollections(root, { order: types });
    expect(planned.repeaters.map(item => [item.requiresFieldTypes, item.plan.ok])).toEqual([[false, true], [true, true], [true, true]]);
  });
});
