import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type {
  ImportCollection,
  ImportLink,
  ImportTable,
} from "../../utils/api/excelImport";
import { DIAGRAM, layoutExcelDiagram } from "../../utils/excelDiagramLayout";

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** Read-only picture of the links; they are edited in the cards below it. */
export function ExcelLinkDiagram({
  tables,
  existing,
  links,
}: {
  tables: ImportTable[];
  existing: ImportCollection[];
  links: ImportLink[];
}) {
  const { t } = useTranslation();
  const layout = useMemo(
    () => layoutExcelDiagram(tables, existing, links),
    [tables, existing, links],
  );
  if (!layout.edges.length) return null;

  return (
    <figure className="mb-4 rounded-ui-lg border border-ui-border bg-ui-page">
      {/* Scrollable areas need keyboard focus. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="ui-focus-ring overflow-x-auto rounded-ui-lg" role="region" aria-label={t("Relationship diagram")} tabIndex={0}>
        <svg
          role="img"
          aria-label={t("{{count}} links between {{tables}} collections. The links are listed below.", {
            count: layout.edges.length,
            tables: layout.boxes.length,
          })}
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="mx-auto block font-ui"
        >
          {layout.boxes.map((box) => (
            <g key={box.id} data-diagram-box={box.title}>
              <rect
                x={box.x}
                y={box.y}
                width={DIAGRAM.boxWidth}
                height={box.height}
                rx={8}
                className="fill-ui-surface stroke-ui-border-strong"
                strokeDasharray={box.existing ? "4 3" : undefined}
              />
              <text x={box.x + 12} y={box.y + 23} className="fill-ui-foreground text-[13px] font-semibold">
                <title>{box.title}</title>
                {shorten(box.title, box.existing ? 15 : 24)}
              </text>
              {box.existing && (
                <text x={box.x + DIAGRAM.boxWidth - 12} y={box.y + 23} textAnchor="end" className="fill-ui-muted text-[11px]">
                  {t("existing")}
                </text>
              )}
              <line
                x1={box.x}
                x2={box.x + DIAGRAM.boxWidth}
                y1={box.y + DIAGRAM.header}
                y2={box.y + DIAGRAM.header}
                className="stroke-ui-border"
              />
              {box.rows.map((row, index) => (
                <text
                  key={row.name}
                  x={box.x + 12}
                  y={box.y + DIAGRAM.header + DIAGRAM.padding + index * DIAGRAM.row + 16}
                  className={row.linked ? "fill-ui-foreground text-[12px] font-medium" : "fill-ui-muted text-[12px]"}
                >
                  <title>{row.label}</title>
                  {shorten(row.label, 26)}
                </text>
              ))}
              {box.hidden > 0 && (
                <text
                  x={box.x + 12}
                  y={box.y + DIAGRAM.header + DIAGRAM.padding + box.rows.length * DIAGRAM.row + 16}
                  className="fill-ui-muted text-[11px]"
                >
                  {t("+{{count}} more", { count: box.hidden })}
                </text>
              )}
            </g>
          ))}
          {layout.edges.map((edge) => (
            <g key={edge.id} data-diagram-edge="">
              <path d={edge.path} fill="none" strokeWidth={1.75} strokeLinejoin="round" className="stroke-ui-success" />
              <text x={edge.many.x} y={edge.many.y} className="fill-ui-muted text-[11px] font-semibold">N</text>
              <text x={edge.one.x} y={edge.one.y} className="fill-ui-muted text-[11px] font-semibold">{edge.oneLabel}</text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="border-t border-ui-border px-4 py-2 text-xs text-ui-muted">
        {t("1 and N: one record can be linked from many rows.")}
      </figcaption>
    </figure>
  );
}
