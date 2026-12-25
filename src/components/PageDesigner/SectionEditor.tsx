import React, { lazy, Suspense, useEffect, useState } from "react";
import { FiBarChart2, FiGrid, FiLayout, FiMoreHorizontal, FiPlus, FiUpload } from "react-icons/fi";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, Select } from "../ui";
import { ComponentBlock, GridCell, GridSection } from "../../types/page";
import { ContainerModel } from "../../utils/api/container";
import type { PageFilterDefinition, PageModel as RuntimePageModel } from "../../utils/api/page";
import { getDesignerEditableCellId } from "../../utils/pageDesignerTableConfig";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import { CellEditor } from "./CellEditor";
import { ComponentModal } from "./ComponentModal";
import { sectionName } from "./componentSummary";
import { openSlots, type GridPosition } from "./gridSlots";
import { DASHBOARD_COMPONENT_TYPE } from "../../dashboardBlocks/types";

const DashboardBlockEditor = lazy(() =>
  import("./DashboardBlockEditor").then((module) => ({ default: module.DashboardBlockEditor })),
);

export interface SectionEditorProps {
  section: GridSection;
  sectionIndex: number;
  onVisualComponentEdit?: (componentId: string) => void;
  schemas: string[];
  containerOptions: { value: string; label: string }[];
  containers: ContainerModel[];
  page: RuntimePageModel;
  filters: PageFilterDefinition[];
  onUpdateSection: (updates: Partial<GridSection>) => void;
  onEditorOpenChange: (open: boolean) => void;
  /** Without a position the cell goes in the next free place. */
  onAddCell: (position?: GridPosition) => void;
  onAddCellWithExcel: () => void;
  onUpdateCell: (cellId: string, updates: Partial<GridCell>) => void;
  onDeleteCell: (cellId: string) => void;
  onDeleteComponent: (cellId: string, componentId: string) => void;
  onCommitComponent: (
    cellId: string,
    component: ComponentBlock,
    editingComponentId?: string,
  ) => Promise<void> | void;
  /** Saves a dashboard block in a new cell at the end of this section. */
  onAddDashboardBlock: (component: ComponentBlock) => Promise<void> | void;
  onOpenDashboardTemplates?: () => void;
  onAddPageFilter: (cellId: string) => void;
  onEditPageFilter: (cellId: string, filter: PageFilterDefinition) => void;
  onDeletePageFilter: (filterId: string) => void;
  selectedCell: string | null;
  setSelectedCell: (cellId: string | null) => void;
}

export const SectionEditor: React.FC<SectionEditorProps> = ({
  section,
  sectionIndex,
  onVisualComponentEdit,
  schemas,
  containerOptions,
  containers,
  page,
  filters,
  onUpdateSection,
  onEditorOpenChange,
  onAddCell,
  onAddCellWithExcel,
  onUpdateCell,
  onDeleteCell,
  onDeleteComponent,
  onCommitComponent,
  onAddDashboardBlock,
  onOpenDashboardTemplates,
  onAddPageFilter,
  onEditPageFilter,
  onDeletePageFilter,
  selectedCell,
  setSelectedCell,
}) => {
  const [showComponentModal, setShowComponentModal] = useState(false);
  // cellId null means the block gets its own new cell.
  const [dashboardTarget, setDashboardTarget] = useState<{
    cellId: string | null;
    component: ComponentBlock | null;
  } | null>(null);
  useEffect(() => {
    onEditorOpenChange(showComponentModal || dashboardTarget !== null);
    return () => onEditorOpenChange(false);
  }, [showComponentModal, dashboardTarget, onEditorOpenChange]);
  const [currentCellId, setCurrentCellId] = useState<string | null>(null);
  const [editingComponent, setEditingComponent] =
    useState<ComponentBlock | null>(null);

  const openComponentModal = (cellId: string, component?: ComponentBlock) => {
    if (component?.type === "custom" && component.props?.visualBuilder && onVisualComponentEdit) {
      onVisualComponentEdit(component.id);
      return;
    }
    const editableCellId = getDesignerEditableCellId(cellId);
    if (editableCellId !== cellId) {
      onUpdateCell(cellId, { id: editableCellId });
    }
    if ((component?.type as string) === DASHBOARD_COMPONENT_TYPE) {
      setDashboardTarget({ cellId: editableCellId, component: component ?? null });
      return;
    }
    setCurrentCellId(editableCellId);
    setEditingComponent(component || null);
    setShowComponentModal(true);
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 p-4">
      <header
        data-testid="section-layout-toolbar"
        className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between"
      >
        <div className="min-w-0 xl:flex-1">
          <p className="text-xs text-ui-muted">Section {sectionIndex + 1}</p>
          <h3 className="truncate text-lg font-semibold tracking-tight text-ui-foreground">{sectionName(section)}</h3>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-32">
            <label htmlFor="section-grid-columns" className="mb-1 block text-xs font-medium text-ui-muted">
              Grid Columns
            </label>
            <Select
              id="section-grid-columns"
              value={section.columns}
              onChange={(e) => onUpdateSection({ columns: parseInt(e.target.value) })}
              className="h-9 w-full"
            >
              {[...new Set([1, 2, 3, 4, section.columns])].map((n) => (
                <option key={n} value={n}>
                  {n} Column{n > 1 ? "s" : ""}
                </option>
              ))}
            </Select>
          </div>
          <div className="mr-2 w-24">
            <label htmlFor="section-grid-gap" className="mb-1 block text-xs font-medium text-ui-muted">
              Gap (pixels)
            </label>
            <Input
              id="section-grid-gap"
              type="number"
              value={section.gap ?? ""}
              onChange={(e) => onUpdateSection({ gap: parseInt(e.target.value) || 0 })}
              className="h-9 w-full"
              min="0"
              max="64"
            />
          </div>
          <GenericButton onClick={() => onAddCell()} iconLeft={<FiPlus size={15} />}>
            Add cell
          </GenericButton>
          <GenericButton
            onClick={() => {
              const emptyCell = section.cells.find(
                (cell) => cell.id === selectedCell && cell.components.length === 0,
              );
              setDashboardTarget({ cellId: emptyCell?.id ?? null, component: null });
            }}
            variant="outline"
            iconLeft={<FiBarChart2 size={15} />}
            title="Metric cards, trend charts, kanban, progress, feeds and more"
          >
            Add dashboard block
          </GenericButton>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="More ways to add content" title="More ways to add content" className="w-9 px-0">
              <FiMoreHorizontal size={16} />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              {onOpenDashboardTemplates && (
                <DropdownMenuItem onClick={onOpenDashboardTemplates}>
                  <FiLayout aria-hidden="true" size={15} className="shrink-0 text-ui-muted" />
                  Add a dashboard template
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onAddCellWithExcel}>
                <FiUpload aria-hidden="true" size={15} className="shrink-0 text-ui-muted" />
                Import a table from Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <section aria-label="Section layout" className="overflow-x-auto p-0.5">
        <div
          data-testid="grid-layout-canvas"
          className="grid min-h-[280px] content-start"
          style={{
            gridTemplateColumns: `repeat(${section.columns}, minmax(${section.columns > 1 ? "15rem" : "0"}, 1fr))`,
            gap: `${section.gap ?? 16}px`,
          }}
        >
          {section.cells.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center rounded-ui-xl border border-dashed border-ui-border-strong py-16 text-center">
              <FiGrid aria-hidden="true" size={24} className="mb-3 text-ui-muted" />
              <p className="text-sm font-medium text-ui-foreground">This section is empty</p>
              <p className="mb-4 mt-1 text-xs text-ui-muted">Cells hold your tables, charts, forms and filters.</p>
              <GenericButton size="sm" variant="outline" onClick={() => onAddCell()} iconLeft={<FiPlus size={15} />}>
                Add your first cell
              </GenericButton>
            </div>
          ) : (
            section.cells.map((cell) => (
              <CellEditor
                key={cell.id}
                cell={cell}
                filters={filters.filter(
                  (filter) =>
                    filter.placement.kind === "cell" &&
                    filter.placement.cellId === cell.id,
                )}
                isSelected={selectedCell === cell.id}
                onSelect={() => setSelectedCell(selectedCell === cell.id ? null : cell.id)}
                onUpdate={(updates) => onUpdateCell(cell.id, updates)}
                onDelete={() => onDeleteCell(cell.id)}
                onAddComponent={() => openComponentModal(cell.id)}
                onAddDashboardBlock={() => setDashboardTarget({ cellId: cell.id, component: null })}
                onAddPageFilter={() => onAddPageFilter(cell.id)}
                onEditPageFilter={(filter) => onEditPageFilter(cell.id, filter)}
                onDeletePageFilter={onDeletePageFilter}
                onDeleteComponent={(componentId) =>
                  onDeleteComponent(cell.id, componentId)
                }
                onEditComponent={(component) =>
                  openComponentModal(cell.id, component)
                }
              />
            ))
          )}
          {openSlots(section).map(({ row, column }) => (
            <button
              key={`${row}-${column}`}
              type="button"
              aria-label={`Add cell at ${row},${column}`}
              onClick={() => onAddCell({ row, column })}
              style={{ gridRow: row, gridColumn: column }}
              className="flex min-h-28 items-center justify-center gap-1.5 rounded-ui-xl border border-dashed border-ui-border-strong text-xs font-medium text-ui-muted transition-colors hover:bg-ui-surface hover:text-ui-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus"
            >
              <FiPlus aria-hidden="true" size={14} />
              Add cell
            </button>
          ))}
        </div>
      </section>

      {dashboardTarget && (
        <Suspense fallback={null}>
          <DashboardBlockEditor
            containers={containers}
            page={page}
            editingComponent={dashboardTarget.component}
            onClose={() => setDashboardTarget(null)}
            onSave={async (component) => {
              if (dashboardTarget.cellId) {
                await onCommitComponent(dashboardTarget.cellId, component, dashboardTarget.component?.id);
              } else {
                await onAddDashboardBlock(component);
              }
              setDashboardTarget(null);
            }}
          />
        </Suspense>
      )}

      {/* Component Modal */}
      {showComponentModal && currentCellId !== null && (
        <ComponentModal
          schemas={schemas}
          containerOptions={containerOptions}
          containers={containers}
          page={page}
          currentCellId={currentCellId}
          editingComponent={editingComponent}
          onClose={() => {
            setShowComponentModal(false);
            setEditingComponent(null);
          }}
          onAdd={async (component) => {
            await onCommitComponent(currentCellId, component, editingComponent?.id);
            setShowComponentModal(false);
            setEditingComponent(null);
          }}
        />
      )}
    </div>
  );
};

// Cell Editor Component
