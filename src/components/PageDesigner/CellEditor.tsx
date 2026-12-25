import React, { Fragment, type ReactNode } from "react";
import {
  FiBarChart2, FiDatabase, FiEdit2, FiFileText, FiFilter, FiFolder, FiGrid, FiLayout, FiPlus, FiSliders, FiTable, FiTrash2,
} from "react-icons/fi";
import type { IconType } from "react-icons";
import type { ComponentBlock, GridCell } from "../../types/page";
import type { PageFilterDefinition } from "../../utils/api/page";
import { Input } from "../ui";
import { ComponentSketch } from "./ComponentSketch";
import { componentName, componentTypeLabel, dashboardConfigOf, humanize } from "./componentSummary";

export interface CellEditorProps {
  cell: GridCell;
  filters: PageFilterDefinition[];
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (updates: Partial<GridCell>) => void;
  onDelete: () => void;
  onAddComponent: () => void;
  onAddDashboardBlock: () => void;
  onAddPageFilter: () => void;
  onEditPageFilter: (filter: PageFilterDefinition) => void;
  onDeletePageFilter: (filterId: string) => void;
  onDeleteComponent: (componentId: string) => void;
  onEditComponent: (component: ComponentBlock) => void;
}

const TYPE_ICONS: Record<string, IconType> = {
  table: FiTable,
  relationMatrix: FiTable,
  tabPanel: FiFolder,
  form: FiFileText,
  text: FiFileText,
  custom: FiLayout,
  infoBlocks: FiGrid,
  distributionBlocks: FiGrid,
};

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus";
const ICON_BUTTON = `flex h-8 w-8 shrink-0 items-center justify-center rounded-ui-md text-ui-muted transition-colors hover:bg-ui-surface-subtle hover:text-ui-foreground ${FOCUS}`;
const DELETE_BUTTON = `flex h-8 w-8 shrink-0 items-center justify-center rounded-ui-md text-ui-muted transition-colors hover:bg-ui-danger-subtle hover:text-ui-danger ${FOCUS}`;

const PLACEMENT = [
  ["row", "Row"],
  ["column", "Column"],
  ["rowSpan", "Row Span"],
  ["colSpan", "Col Span"],
] as const;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What the component is and what fills it, e.g. "Table · orders · 6 columns". */
const detailsOf = (component: ComponentBlock): string[] => {
  const { dataBinding: binding, table, relationMatrix: matrix, tabs } = component;
  const dashboard = dashboardConfigOf(component);
  const theme = table?.theme && (table.theme.preset || table.theme.mode || "custom");
  return [
    dashboard ? (dashboard.source === "static" ? "Typed-in data" : "Preview uses sample data") : "",
    matrix ? `${matrix.rowSchemaName} × ${matrix.columnSchemaName}` : "",
    !binding && component.form ? component.form.schemaName : "",
    table?.columns?.length ? plural(table.columns.length, "column") : "",
    table?.filterPanel?.inputs?.length ? plural(table.filterPanel.inputs.length, "filter") : "",
    theme ? `${humanize(theme)} theme` : "",
    tabs?.length ? plural(tabs.length, "tab") : "",
  ].filter(Boolean);
};

function DataSource({ binding }: { binding: NonNullable<ComponentBlock["dataBinding"]> }) {
  const process = binding.pipelineName || binding.workflowName;
  return (
    <span className="inline-flex min-w-0 items-center gap-1" title={`Data from ${binding.kind}`}>
      <FiDatabase aria-hidden="true" size={11} className="shrink-0" />
      <span className="truncate font-mono">{process || binding.schemaName}</span>
      {process && binding.schemaName && <span className="truncate">in {binding.schemaName}</span>}
    </span>
  );
}

function ComponentCard({ component, onEdit, onDelete }: {
  component: ComponentBlock;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const Icon = TYPE_ICONS[component.type] ?? FiBarChart2;
  const type = componentTypeLabel(component);
  const name = componentName(component);
  const binding = component.dataBinding;
  const facts: ReactNode[] = [
    ...(name !== type ? [type] : []),
    ...(binding && (binding.schemaName || binding.pipelineName || binding.workflowName) ? [<DataSource binding={binding} />] : []),
    ...detailsOf(component),
  ];
  return (
    <article className="group/component relative rounded-ui-lg border border-ui-border bg-ui-surface transition-shadow focus-within:border-ui-border-strong hover:border-ui-border-strong hover:shadow-ui-sm">
      <div className="flex items-center gap-2.5 py-2 pl-3 pr-2">
        <Icon aria-hidden="true" size={15} className="shrink-0 text-ui-muted" />
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-[13px] font-semibold text-ui-foreground">{name}</h4>
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-ui-muted">
            {facts.map((fact, index) => (
              <Fragment key={index}>
                {index > 0 && <span aria-hidden="true">·</span>}
                {typeof fact === "string" ? <span>{fact}</span> : fact}
              </Fragment>
            ))}
          </p>
        </div>
        {/* The button's hit area covers the whole card, so clicking the preview opens the editor. */}
        <button
          type="button"
          onClick={onEdit}
          title="Edit Component"
          aria-label={`Edit ${name}`}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-ui-md px-2.5 text-xs font-medium text-ui-muted transition-colors after:absolute after:inset-0 after:rounded-ui-lg after:content-[''] hover:text-ui-foreground group-hover/component:text-ui-foreground ${FOCUS}`}
        >
          <FiEdit2 aria-hidden="true" size={13} />
          Edit
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete Component"
          aria-label={`Delete ${name}`}
          className={`relative z-10 ${DELETE_BUTTON}`}
        >
          <FiTrash2 aria-hidden="true" size={14} />
        </button>
      </div>
      <div className="rounded-b-ui-lg border-t border-ui-border bg-ui-page p-3">
        <ComponentSketch component={component} />
      </div>
    </article>
  );
}

export const CellEditor: React.FC<CellEditorProps> = ({
  cell,
  filters,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
  onAddComponent,
  onAddDashboardBlock,
  onAddPageFilter,
  onEditPageFilter,
  onDeletePageFilter,
  onDeleteComponent,
  onEditComponent,
}) => {
  const place = `${cell.row},${cell.column}`;
  const isEmpty = cell.components.length === 0;
  return (
    <div
      className={`flex min-w-0 flex-col rounded-ui-xl border bg-ui-surface p-2 transition-colors ${
        isSelected ? "border-ui-ink ring-1 ring-ui-ink" : "border-ui-border"
      }`}
      style={{
        gridRow: `${cell.row} / span ${cell.rowSpan || 1}`,
        gridColumn: `${cell.column} / span ${cell.colSpan || 1}`,
      }}
    >
      <div className="mb-1.5 flex items-center gap-0.5">
        <button
          type="button"
          aria-label={`Select cell ${place}`}
          aria-pressed={isSelected}
          title="Position and size"
          onClick={onSelect}
          className={`mr-auto flex h-8 min-w-0 items-center gap-1.5 rounded-ui-md px-2 text-xs font-medium transition-colors ${FOCUS} ${
            isSelected ? "bg-ui-ink text-white" : "text-ui-muted hover:bg-ui-surface-subtle hover:text-ui-foreground"
          }`}
        >
          <FiSliders aria-hidden="true" size={13} className="shrink-0" />
          <span className="truncate">Cell {place}</span>
        </button>
        <button type="button" onClick={onAddComponent} className={ICON_BUTTON} title="Add component" aria-label={`Add component to cell ${place}`}>
          <FiPlus aria-hidden="true" size={16} />
        </button>
        <button type="button" onClick={onAddPageFilter} className={ICON_BUTTON} title="Add page filter" aria-label={`Add page filter to cell ${place}`}>
          <FiFilter aria-hidden="true" size={14} />
        </button>
        <button type="button" onClick={onDelete} className={DELETE_BUTTON} title="Delete cell" aria-label={`Delete cell ${place}`}>
          <FiTrash2 aria-hidden="true" size={14} />
        </button>
      </div>

      {isSelected && (
        <div className="mb-2 grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-2 rounded-ui-lg bg-ui-surface-subtle p-2.5">
          {PLACEMENT.map(([key, label]) => (
            <label key={key} className="block">
              <span className="mb-1 block text-[11px] font-medium text-ui-muted">{label}</span>
              <Input
                type="number"
                min="1"
                value={cell[key] || 1}
                onChange={(event) => onUpdate({ [key]: parseInt(event.target.value) || 1 })}
                className="w-full px-2 py-1.5 text-xs"
              />
            </label>
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col gap-2">
        {filters.map((filter) => (
          <div key={filter.id} className="flex items-center gap-2.5 rounded-ui-lg border border-ui-border py-1.5 pl-3 pr-2">
            <FiFilter aria-hidden="true" size={14} className="shrink-0 text-ui-muted" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold text-ui-foreground">{filter.label || filter.key}</div>
              <div className="truncate font-mono text-[11px] text-ui-muted">{filter.key} · {filter.type}</div>
            </div>
            <button type="button" onClick={() => onEditPageFilter(filter)} className={ICON_BUTTON} title="Edit Page Filter" aria-label={`Edit filter ${filter.label || filter.key}`}>
              <FiEdit2 aria-hidden="true" size={13} />
            </button>
            <button type="button" onClick={() => onDeletePageFilter(filter.id)} className={DELETE_BUTTON} title="Delete Page Filter" aria-label={`Delete filter ${filter.label || filter.key}`}>
              <FiTrash2 aria-hidden="true" size={14} />
            </button>
          </div>
        ))}
        {isEmpty ? (
          <div className="flex min-h-28 flex-1 flex-col items-center justify-center gap-2.5 rounded-ui-lg border border-dashed border-ui-border-strong p-4 text-center">
            <p className="text-xs text-ui-muted">What should go here?</p>
            <div className="flex flex-wrap justify-center gap-2">
              {([["Component", FiTable, onAddComponent], ["Dashboard block", FiBarChart2, onAddDashboardBlock]] as const).map(([label, Icon, onClick]) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className={`flex h-8 items-center gap-1.5 rounded-ui-md border border-ui-border bg-ui-surface px-3 text-xs font-medium text-ui-foreground hover:bg-ui-surface-subtle ${FOCUS}`}
                >
                  <Icon aria-hidden="true" size={13} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          cell.components.map((component) => (
            <ComponentCard
              key={component.id}
              component={component}
              onEdit={() => onEditComponent(component)}
              onDelete={() => onDeleteComponent(component.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};
