import {
  isLinkComplete,
  type ImportCollection,
  type ImportLink,
  type ImportTable,
} from "./api/excelImport";

export const DIAGRAM = {
  boxWidth: 200,
  header: 36,
  row: 24,
  padding: 8,
  columnGap: 96,
  rowGap: 28,
  margin: 16,
  otherColumns: 3,
};

export interface DiagramBox {
  id: string;
  title: string;
  existing: boolean;
  rows: { name: string; label: string; linked: boolean }[];
  hidden: number;
  x: number;
  y: number;
  height: number;
}

export interface DiagramEdge {
  id: string;
  path: string;
  /** Position of the "N" and "1" ends. */
  many: { x: number; y: number };
  one: { x: number; y: number };
  oneLabel: "1" | "N";
}

const boxId = (kind: string, key: string) => `${kind}:${key}`;

/**
 * Places linked-to collections on the left and the files that point to them
 * on the right, each as close as possible, so most lines cross a single gap.
 */
export function layoutExcelDiagram(
  tables: ImportTable[],
  existing: ImportCollection[],
  allLinks: ImportLink[],
) {
  const links = allLinks.filter(isLinkComplete);
  const linkedColumns = new Map<string, Set<string>>();
  const mark = (id: string, column: string) =>
    linkedColumns.set(id, (linkedColumns.get(id) ?? new Set()).add(column));
  const edges = links.map((link) => {
    const from = boxId("file", link.source);
    const to = boxId(link.target.kind, link.target.key);
    mark(from, link.column);
    mark(to, link.matchBy);
    return { link, from, to };
  });

  // Distance from the rightmost files. Bounded, so a circle cannot hang it.
  const level = new Map<string, number>();
  for (let pass = 0; pass <= tables.length; pass += 1) {
    edges.forEach(({ from, to }) => {
      if (from === to) return;
      const next = Math.min((level.get(from) ?? 0) + 1, tables.length);
      if (next > (level.get(to) ?? 0)) level.set(to, next);
    });
  }

  const sources = [
    ...tables.map((table) => ({
      id: boxId("file", table.key),
      title: table.displayName,
      existing: false,
      columns: table.columns,
    })),
    ...existing
      .map((item) => ({
        id: boxId("existing", item.schemaName),
        title: item.schemaName,
        existing: true,
        columns: item.columns,
      }))
      .filter((item) => linkedColumns.has(item.id)),
  ];

  const deepest = Math.max(0, ...sources.map((item) => level.get(item.id) ?? 0));
  const bottoms: number[] = [];
  const boxes = new Map<string, DiagramBox>();
  sources.forEach((item) => {
    const column = deepest - (level.get(item.id) ?? 0);
    const linked = linkedColumns.get(item.id) ?? new Set<string>();
    let others = 0;
    const rows = item.columns
      .filter(
        ({ name }) => linked.has(name) || ++others <= DIAGRAM.otherColumns,
      )
      .map(({ name, label }) => ({ name, label, linked: linked.has(name) }));
    const hidden = item.columns.length - rows.length;
    const height =
      DIAGRAM.header +
      DIAGRAM.padding * 2 +
      (rows.length + (hidden ? 1 : 0)) * DIAGRAM.row;
    const y = bottoms[column] ?? DIAGRAM.margin;
    bottoms[column] = y + height + DIAGRAM.rowGap;
    boxes.set(item.id, {
      id: item.id,
      title: item.title,
      existing: item.existing,
      rows,
      hidden,
      x: DIAGRAM.margin + column * (DIAGRAM.boxWidth + DIAGRAM.columnGap),
      y,
      height,
    });
  });

  const rowY = (box: DiagramBox, name: string) =>
    box.y +
    DIAGRAM.header +
    DIAGRAM.padding +
    (box.rows.findIndex((row) => row.name === name) + 0.5) * DIAGRAM.row;
  const columnAt = (box: DiagramBox) =>
    Math.round(
      (box.x - DIAGRAM.margin) / (DIAGRAM.boxWidth + DIAGRAM.columnGap),
    );
  const contentBottom = Math.max(
    DIAGRAM.margin,
    ...[...boxes.values()].map((box) => box.y + box.height),
  );
  let lanes = 0;

  const drawn: DiagramEdge[] = edges.flatMap(({ link, from, to }, index) => {
    const source = boxes.get(from);
    const target = boxes.get(to);
    if (!source || !target) return [];
    const sy = rowY(source, link.column);
    const ty = rowY(target, link.matchBy);
    const right = target.x + DIAGRAM.boxWidth;
    const base = {
      id: `${index}:${from}:${link.column}`,
      oneLabel: link.multiple ? ("N" as const) : ("1" as const),
    };

    if (from === to || columnAt(source) <= columnAt(target)) {
      // A file linking to itself (or a circle being edited) loops on the right.
      const start = source.x + DIAGRAM.boxWidth;
      const bend = Math.max(start, right) + 36;
      return [{
        ...base,
        path: `M ${start} ${sy} C ${bend} ${sy}, ${bend} ${ty}, ${right} ${ty}`,
        many: { x: start + 8, y: sy - 6 },
        one: { x: right + 8, y: ty - 6 },
      }];
    }

    const start = source.x;
    const ends = {
      many: { x: start - 16, y: sy - 6 },
      one: { x: right + 8, y: ty - 6 },
    };
    if (columnAt(source) - columnAt(target) === 1) {
      const middle = (start + right) / 2;
      return [{
        ...base,
        ...ends,
        path: `M ${start} ${sy} C ${middle} ${sy}, ${middle} ${ty}, ${right} ${ty}`,
      }];
    }
    // Longer lines run underneath, so they never disappear behind a box.
    lanes += 1;
    const lane = contentBottom + lanes * 14;
    const outer = start - 28 - lanes * 6;
    const inner = right + 28 + lanes * 6;
    return [{
      ...base,
      ...ends,
      path: `M ${start} ${sy} H ${outer} V ${lane} H ${inner} V ${ty} H ${right}`,
    }];
  });

  return {
    boxes: [...boxes.values()],
    edges: drawn,
    width:
      DIAGRAM.margin * 2 +
      (deepest + 1) * DIAGRAM.boxWidth +
      deepest * DIAGRAM.columnGap +
      (edges.some((edge) => edge.from === edge.to) ? 40 : 0),
    height: contentBottom + lanes * 14 + DIAGRAM.margin,
  };
}
