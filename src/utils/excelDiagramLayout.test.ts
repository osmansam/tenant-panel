import { describe, expect, it } from "vitest";
import type { ImportLink, ImportTable } from "./api/excelImport";
import { DIAGRAM, layoutExcelDiagram } from "./excelDiagramLayout";

const table = (key: string, displayName: string, names: string[]): ImportTable => ({
  key, displayName, fileName: `${displayName}.xlsx`, schemaName: key, rowCount: 1, nameTaken: false,
  columns: names.map((name) => ({ name, label: name, type: "string" })),
});
const link = (source: string, column: string, target: string, extra: Partial<ImportLink> = {}): ImportLink => ({
  source, column, target: { kind: "file", key: target }, matchBy: column, showAs: column,
  multiple: false, onMissing: "", onAmbiguous: "", ...extra,
});
const tables = [
  table("customers", "Customers", ["customer_id", "name", "email"]),
  table("products", "Products", ["product_id", "name", "price"]),
  table("orders", "Orders", ["order_id", "customer_id", "date"]),
  table("items", "Order Items", ["order_id", "product_id", "quantity"]),
];
const links = [link("orders", "customer_id", "customers"), link("items", "order_id", "orders"), link("items", "product_id", "products")];

describe("layoutExcelDiagram", () => {
  it("places linked collections side by side without overlaps", () => {
    const { boxes, edges, width } = layoutExcelDiagram(tables, [], links);
    const x = Object.fromEntries(boxes.map((box) => [box.title, box.x]));
    expect(x.Customers).toBeLessThan(x.Orders);
    expect(x.Orders).toBe(x.Products);
    expect(x.Orders).toBeLessThan(x["Order Items"]);
    expect(edges).toHaveLength(3);
    boxes.forEach((a, index) =>
      boxes.slice(index + 1).forEach((b) => {
        expect(a.x === b.x && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
      }),
    );
    expect(Math.max(...boxes.map((box) => box.x + DIAGRAM.boxWidth))).toBeLessThanOrEqual(width);
  });

  it("routes a link that skips a level below every box", () => {
    const { boxes, edges, height } = layoutExcelDiagram(tables, [], [...links, link("items", "quantity", "customers", { matchBy: "name" })]);
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    const lane = Number(/V ([\d.]+)/.exec(edges[3].path)?.[1]);
    expect(lane).toBeGreaterThan(bottom);
    expect(lane).toBeLessThan(height);
  });

  it("always shows linked columns and counts the rest", () => {
    const wide = table("wide", "Wide", ["a", "b", "c", "d", "e", "customer_id"]);
    const { boxes } = layoutExcelDiagram([tables[0], wide], [], [link("wide", "customer_id", "customers", { multiple: true })]);
    const box = boxes.find((item) => item.title === "Wide");
    expect(box?.rows.map((row) => row.name)).toEqual(["a", "b", "c", "customer_id"]);
    expect(box?.hidden).toBe(2);
  });

  it("survives links to itself, circles and unfinished links", () => {
    const { edges } = layoutExcelDiagram(tables, [], [
      link("orders", "date", "orders", { matchBy: "order_id" }),
      link("orders", "customer_id", "customers"),
      link("customers", "email", "orders", { matchBy: "date" }),
      link("items", "", ""),
    ]);
    expect(edges).toHaveLength(3);
    edges.forEach((edge) => expect(edge.path).not.toContain("NaN"));
  });
});
