import type { ImportLink, ImportPage, ImportTable } from "./api/excelImport";
import { createUrlSlug } from "./urlSlug";

export type PageLayout = "separate" | "grouped" | "tabs" | "none";

export const NEW_PAGE = -1;
export const NO_PAGE = -2;

/** "order_items" reads as "Order items" in a menu. */
export const pageTitle = (table: ImportTable) => {
  const words = table.displayName.replace(/[_\s]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const compact = (name: string) => createUrlSlug(name).replace(/-/g, "");
const singular = (name: string) =>
  compact(name).replace(/(ies|ler|lar|s)$/, "");
const extendsName = (name: string, base: string) =>
  singular(base).length > 2 &&
  compact(name).includes(singular(base)) &&
  !compact(base).includes(singular(name));

/**
 * Files that are used together: a detail list such as Order Items stays with
 * Orders, and a short list of values that only one file repeats, such as
 * regions, stays with that file.
 */
const groupRelated = (tables: ImportTable[], links: ImportLink[]) => {
  const parents = new Map<string, string>();
  const between = links.filter(
    (link) => link.target.kind === "file" && link.target.key !== link.source,
  );
  const find = (key: string) => tables.find((table) => table.key === key);

  for (const { source, target } of between) {
    const from = find(source);
    const to = find(target.key);
    if (from && to && extendsName(from.displayName, to.displayName)) {
      parents.set(source, target.key);
    }
  }
  const main = new Set(parents.values());
  for (const table of tables) {
    const users = new Set(
      between
        .filter((link) => link.target.key === table.key)
        .map((link) => link.source),
    );
    const user = users.size === 1 ? find([...users][0]) : undefined;
    const isShortList =
      user &&
      table.columns.length <= 2 &&
      table.rowCount * 3 <= user.rowCount &&
      !main.has(table.key) &&
      !links.some((link) => link.source === table.key);
    if (isShortList) parents.set(table.key, user.key);
  }

  const rootOf = (key: string) => {
    const seen = new Set<string>();
    let current = key;
    while (parents.has(current) && !seen.has(current)) {
      seen.add(current);
      current = parents.get(current)!;
    }
    return current;
  };
  const roots = tables.map((table) => rootOf(table.key));
  return tables
    .filter((table) => roots.includes(table.key))
    .map((root) => [
      root,
      ...tables.filter(
        (table, index) => table !== root && roots[index] === root.key,
      ),
    ]);
};

const toPage = (tables: ImportTable[], name = pageTitle(tables[0])) => ({
  name,
  tables: tables.map((table) => ({ key: table.key, title: pageTitle(table) })),
});

export const suggestLayout = (
  tables: ImportTable[],
  links: ImportLink[],
): PageLayout => {
  const count = groupRelated(tables, links).length;
  if (count === tables.length) return "separate";
  return count === 1 ? "tabs" : "grouped";
};

export const layoutPages = (
  layout: PageLayout,
  tables: ImportTable[],
  links: ImportLink[],
  sharedName: string,
): ImportPage[] => {
  if (layout === "none") return [];
  if (layout === "tabs") return [toPage(tables, sharedName)];
  if (layout === "grouped") {
    return groupRelated(tables, links).map((group) => toPage(group));
  }
  return tables.map((table) => toPage([table]));
};

/** Moves one file to another page, and drops a page left with nothing. */
export const moveTable = (
  pages: ImportPage[],
  table: ImportPage["tables"][number],
  target: number,
) => {
  const next = pages.map((page, index) => {
    const others = page.tables.filter((item) => item.key !== table.key);
    return {
      ...page,
      tables: index === target ? [...others, table] : others,
    };
  });
  if (target === NEW_PAGE) next.push({ name: table.title, tables: [table] });
  return next.filter((page) => page.tables.length > 0);
};

export const pagesComplete = (pages: ImportPage[]) =>
  pages.every(
    (page) =>
      page.name.trim() &&
      (page.tables.length === 1 ||
        page.tables.every((table) => table.title.trim())),
  );

/** With one file there are no tabs, so its heading follows the page name. */
export const plannedPages = (pages: ImportPage[]): ImportPage[] =>
  pages.map((page) => ({
    name: page.name.trim(),
    tables: page.tables.map((table) => ({
      key: table.key,
      title: (page.tables.length === 1 ? page.name : table.title).trim(),
    })),
  }));
