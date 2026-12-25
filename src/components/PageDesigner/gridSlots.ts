import type { GridSection } from "../../types/page";

export interface GridPosition {
  row: number;
  column: number;
}

/** Free positions in the rows that already hold a cell, taking spans into account. */
export const openSlots = (section: GridSection): GridPosition[] => {
  const taken = new Set<string>();
  for (const cell of section.cells) {
    for (let row = cell.row; row < cell.row + (cell.rowSpan || 1); row++) {
      for (let column = cell.column; column < cell.column + (cell.colSpan || 1); column++) {
        taken.add(`${row},${column}`);
      }
    }
  }
  const rows = [...new Set(section.cells.map((cell) => cell.row))].sort((a, b) => a - b);
  return rows.flatMap((row) =>
    Array.from({ length: section.columns }, (_, index) => ({ row, column: index + 1 })).filter(
      (slot) => !taken.has(`${slot.row},${slot.column}`),
    ),
  );
};

/** The first free position in the last row, otherwise a new row underneath. */
export const nextCellPosition = (section: GridSection): GridPosition => {
  if (section.cells.length === 0) return { row: 1, column: 1 };
  const lastRow = Math.max(...section.cells.map((cell) => cell.row));
  return (
    openSlots(section).find((slot) => slot.row === lastRow) ?? {
      row: Math.max(...section.cells.map((cell) => cell.row + (cell.rowSpan || 1))),
      column: 1,
    }
  );
};
