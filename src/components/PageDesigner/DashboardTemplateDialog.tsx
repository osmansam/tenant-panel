import { useMemo, useState } from "react";
import DashboardBlockView from "../../dashboardBlocks/DashboardBlockView";
import { DASHBOARD_TEMPLATES, buildTemplateSection } from "../../dashboardBlocks/templates";
import type { DashboardBlockConfig } from "../../dashboardBlocks/types";
import type { GridSection } from "../../types/page";
import { cn } from "../../utils/cn";
import { Button, WorkspaceDialog } from "../ui";

/** Ready-made sections filled with sample data that can be edited block by block. */
export function DashboardTemplateDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (section: GridSection) => void }) {
  const [selectedId, setSelectedId] = useState(DASHBOARD_TEMPLATES[0].id);
  const template = DASHBOARD_TEMPLATES.find((item) => item.id === selectedId) ?? DASHBOARD_TEMPLATES[0];
  const section = useMemo(() => buildTemplateSection(template), [template]);
  return (
    <WorkspaceDialog
      open
      size="workspace"
      title="Dashboard templates"
      description="Adds a section with sample data. Edit each block to connect your own."
      onClose={onClose}
      bodyClassName="p-0 sm:p-0"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onAdd(section)}>Use this template</Button>
        </div>
      }
    >
      <div className="grid min-h-full grid-cols-[minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div role="group" aria-label="Templates" className="flex flex-col gap-1 p-4 lg:border-r lg:border-ui-border">
          {DASHBOARD_TEMPLATES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === template.id}
              onClick={() => setSelectedId(item.id)}
              className={cn(
                "rounded-ui-lg px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus",
                item.id === template.id ? "bg-ui-neutral-subtle" : "hover:bg-ui-surface-subtle",
              )}
            >
              <span className="block text-sm font-medium text-ui-foreground">{item.name}</span>
              <span className="mt-0.5 block text-xs leading-4 text-ui-muted">{item.description}</span>
            </button>
          ))}
        </div>
        <div role="region" aria-label={`${template.name} preview`} className="min-w-0 overflow-x-auto bg-ui-page p-5 sm:p-6">
          <div className="grid min-w-[56rem]" style={{ gridTemplateColumns: `repeat(${section.columns}, minmax(0, 1fr))`, gap: section.gap }}>
            {section.cells.map((cell) => {
              const block = cell.components[0];
              const config = block.props?.dashboard as DashboardBlockConfig;
              return (
                <div key={cell.id} className="flex min-w-0 flex-col" style={{ gridRow: cell.row, gridColumn: `${cell.column} / span ${cell.colSpan || 1}` }}>
                  <DashboardBlockView config={config} rows={config.rows ?? []} title={block.title} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </WorkspaceDialog>
  );
}
