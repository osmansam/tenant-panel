import { describe, expect, it } from "vitest";
import type { ImportLink, ImportTable } from "./api/excelImport";
import { layoutPages, moveTable, NEW_PAGE, NO_PAGE, pagesComplete, plannedPages, suggestLayout } from "./excelPages";

const table = (key: string, displayName: string, columns = 4, rowCount = 30): ImportTable => ({
  key, displayName, fileName: `${displayName}.xlsx`, schemaName: displayName, rowCount, nameTaken: false,
  columns: Array.from({ length: columns }, (_, index) => ({ name: `c${index}`, label: `C${index}`, type: "string" })),
});
const link = (source: string, target: string, kind: "file" | "existing" = "file"): ImportLink => ({
  source, column: `to${target}`, target: { kind, key: target }, matchBy: "c0", showAs: "c0", multiple: false, onMissing: "", onAmbiguous: "",
});
const shape = (tables: ImportTable[], links: ImportLink[]) =>
  layoutPages("grouped", tables, links, "All").map((page) => page.tables.map((item) => item.title));

describe("excel pages", () => {
  const shop = [table("0", "Order Items"), table("1", "Orders"), table("2", "Customers"), table("3", "regions", 2, 4)];
  const shopLinks = [link("0", "1"), link("1", "2"), link("2", "3")];

  it("keeps detail files and short lists with the file they belong to", () => {
    expect(suggestLayout(shop, shopLinks)).toBe("grouped");
    expect(shape(shop, shopLinks)).toEqual([["Orders", "Order Items"], ["Customers", "Regions"]]);
    const turkish = [table("0", "siparişler"), table("1", "sipariş_kalemleri")];
    expect(shape(turkish, [link("1", "0")])).toEqual([["Siparişler", "Sipariş kalemleri"]]);
    expect(suggestLayout(turkish, [link("1", "0")])).toBe("tabs");
  });

  it("keeps ordinary, shared and unlinked files apart", () => {
    expect(suggestLayout([table("0", "Orders"), table("1", "Customers")], [link("0", "1")])).toBe("separate");
    expect(suggestLayout([table("0", "Orders"), table("1", "Order Items")], [])).toBe("separate");
    const shared = [table("0", "Orders"), table("1", "Customers"), table("2", "Cities", 1, 4)];
    expect(suggestLayout(shared, [link("0", "2"), link("1", "2")])).toBe("separate");
    expect(suggestLayout([table("0", "Orders"), table("1", "Customers", 2, 25)], [link("0", "1")])).toBe("separate");
    expect(suggestLayout([table("0", "Orders")], [link("0", "customers", "existing")])).toBe("separate");
  });

  it("keeps every file exactly once, even when links form a circle", () => {
    const circle = [table("0", "Orders"), table("1", "Order Items"), table("2", "Order Items Notes")];
    for (const links of [[link("1", "0"), link("0", "1")], [link("2", "1"), link("1", "0"), link("0", "2")]]) {
      expect(shape(circle, links).flat().sort()).toEqual(["Order Items", "Order Items Notes", "Orders"]);
    }
  });

  it("builds the other layouts", () => {
    expect(layoutPages("tabs", shop, shopLinks, "All")).toMatchObject([{ name: "All", tables: [{ key: "0" }, { key: "1" }, { key: "2" }, { key: "3" }] }]);
    expect(layoutPages("separate", shop, shopLinks, "All").map((page) => page.name)).toEqual(["Order Items", "Orders", "Customers", "Regions"]);
    expect(layoutPages("none", shop, shopLinks, "All")).toEqual([]);
  });

  it("moves files between pages and drops an empty page", () => {
    const pages = layoutPages("separate", shop.slice(0, 2), [], "All");
    const items = pages[0].tables[0];
    const together = moveTable(pages, items, 1);
    expect(together).toEqual([{ name: "Orders", tables: [pages[1].tables[0], items] }]);
    expect(moveTable(together, items, NEW_PAGE)[1]).toEqual({ name: "Order Items", tables: [items] });
    expect(moveTable(together, items, NO_PAGE)).toEqual([pages[1]]);
  });

  it("needs names, and uses the page name when there are no tabs", () => {
    const one = [{ name: " Clients ", tables: [{ key: "0", title: "Customers" }] }];
    expect(plannedPages(one)).toEqual([{ name: "Clients", tables: [{ key: "0", title: "Clients" }] }]);
    expect(pagesComplete(one)).toBe(true);
    expect(pagesComplete([{ name: " ", tables: one[0].tables }])).toBe(false);
    expect(pagesComplete([{ name: "A", tables: [one[0].tables[0], { key: "1", title: "" }] }])).toBe(false);
  });
});
