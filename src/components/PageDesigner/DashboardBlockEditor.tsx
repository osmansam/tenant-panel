import { useId, useMemo, useRef, useState } from "react";
import { FiArrowDown, FiArrowUp, FiPlus, FiTrash2 } from "react-icons/fi";
import DashboardBlockView from "../../dashboardBlocks/DashboardBlockView";
import { DASHBOARD_SAMPLES, guessFields, identityFields, previewRows, staticConfig } from "../../dashboardBlocks/samples";
import { cleanDashboardConfig, cleanSeries, dashboardProblem } from "../../dashboardBlocks/config";
import {
  DASHBOARD_COMPONENT_TYPE, DASHBOARD_VARIANTS, toText,
  type DashboardBlockConfig, type DashboardOptions, type DashboardRow, type DashboardSeries,
  type DashboardSource, type DashboardVariant,
} from "../../dashboardBlocks/types";
import type { ComponentBlock, DataBinding, ParameterBinding } from "../../types/page";
import type { ContainerModel } from "../../utils/api/container";
import type { PageModel as RuntimePageModel, ParameterBinding as RuntimeParameterBinding } from "../../utils/api/page";
import { createRuntimeId, validatePageBindings } from "../../utils/pageBindings";
import { cn } from "../../utils/cn";
import { Button, Field, Input, Select, Switch, WorkspaceDialog } from "../ui";
import {
  extractPipelineParams, extractWorkflowParams, inferPipelineOutputFields, inferWorkflowOutputFields, schemaFieldNames,
} from "./designerSourceInference";
import ParameterBindingsEditor from "./ParameterBindingsEditor";

interface DashboardBlockEditorProps {
  containers: ContainerModel[];
  page: RuntimePageModel;
  editingComponent: ComponentBlock | null;
  onClose: () => void;
  onSave: (component: ComponentBlock) => Promise<void> | void;
}

const VARIANTS = Object.keys(DASHBOARD_VARIANTS) as DashboardVariant[];
const SOURCES: Record<DashboardSource, string> = {
  static: "Typed in here", schema: "Schema records", pipeline: "Pipeline", workflow: "Workflow",
};

const splitList = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean);

function SeriesEditor({ title, items, listId, onChange }: {
  title: string; items: DashboardSeries[]; listId?: string; onChange: (items: DashboardSeries[]) => void;
}) {
  const update = (index: number, change: Partial<DashboardSeries>) =>
    onChange(items.map((item, at) => (at === index ? { ...item, ...change } : item)));
  const move = (index: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(index, 1));
    onChange(next);
  };
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-ui-foreground">{title}</legend>
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input aria-label={`${title} ${index + 1} field`} placeholder="Field" list={listId} value={item.field} onChange={(event) => update(index, { field: event.target.value })} />
          <Input aria-label={`${title} ${index + 1} label`} placeholder="Label" value={item.label ?? ""} onChange={(event) => update(index, { label: event.target.value })} />
          <Button variant="icon" size="sm" aria-label={`Move ${title.toLowerCase()} ${index + 1} up`} disabled={index === 0} onClick={() => move(index, index - 1)}><FiArrowUp size={14} /></Button>
          <Button variant="icon" size="sm" aria-label={`Move ${title.toLowerCase()} ${index + 1} down`} disabled={index === items.length - 1} onClick={() => move(index, index + 1)}><FiArrowDown size={14} /></Button>
          <Button variant="icon" size="sm" aria-label={`Remove ${title.toLowerCase()} ${index + 1}`} onClick={() => onChange(items.filter((_, at) => at !== index))}><FiTrash2 size={14} /></Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" disabled={items.length >= 12} onClick={() => onChange([...items, { field: "" }])}><FiPlus size={14} /> Add</Button>
    </fieldset>
  );
}

function RowsEditor({ columns, rows, onChange }: {
  columns: { key: string; label: string }[]; rows: DashboardRow[]; onChange: (rows: DashboardRow[]) => void;
}) {
  return (
    <div>
      <div className="overflow-x-auto rounded-ui-md border border-ui-border">
        <table className="w-full text-sm">
          <thead className="bg-ui-surface-subtle text-left text-xs text-ui-muted">
            <tr>{columns.map((column) => <th key={column.key} className="whitespace-nowrap px-2 py-2 font-medium">{column.label}</th>)}<th><span className="sr-only">Remove</span></th></tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-t border-ui-border">
                {columns.map((column) => (
                  <td key={column.key} className="min-w-[7.5rem] p-1">
                    <Input
                      className="h-8"
                      aria-label={`Row ${index + 1} ${column.label}`}
                      value={toText(row[column.key])}
                      onChange={(event) => onChange(rows.map((item, at) => (at === index ? { ...item, [column.key]: event.target.value } : item)))}
                    />
                  </td>
                ))}
                <td className="p-1"><Button variant="icon" size="sm" aria-label={`Remove row ${index + 1}`} onClick={() => onChange(rows.filter((_, at) => at !== index))}><FiTrash2 size={14} /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button className="mt-2" variant="ghost" size="sm" disabled={rows.length >= 100} onClick={() => onChange([...rows, {}])}><FiPlus size={14} /> Add row</Button>
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-4 border-t border-ui-border pt-5">
    <h3 className="text-sm font-semibold text-ui-foreground">{title}</h3>
    {children}
  </section>
);

export function DashboardBlockEditor({ containers, page, editingComponent, onClose, onSave }: DashboardBlockEditorProps) {
  const saved = editingComponent?.props?.dashboard as DashboardBlockConfig | undefined;
  const [config, setConfig] = useState<DashboardBlockConfig>(() => structuredClone(saved) ?? staticConfig("metrics"));
  const [title, setTitle] = useState(editingComponent?.title ?? "");
  const [binding, setBinding] = useState<DataBinding>(() => editingComponent?.dataBinding ?? { kind: "schema" });
  const [componentId] = useState(() => editingComponent?.id ?? createRuntimeId("cmp"));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const fieldListId = useId();

  const { variant, source } = config;
  const info = DASHBOARD_VARIANTS[variant];
  const options = config.options ?? {};
  const container = containers.find((item) => item.schemaName === binding.schemaName);
  // Set under "Component connections"; the block then reads that request instead.
  const connected = !!editingComponent?.requestBindings?.data;

  const sourceFields = (kind: DashboardSource, next: DataBinding): string[] => {
    const owner = containers.find((item) => item.schemaName === next.schemaName);
    const pipeline = owner?.pipelines?.find((item) => item.name === next.pipelineName);
    const workflow = owner?.workflows?.find((item) => item.name === next.workflowName);
    if (kind === "pipeline") return pipeline ? inferPipelineOutputFields(pipeline, owner?.fields || []) : [];
    if (kind === "workflow") return workflow ? inferWorkflowOutputFields(workflow, containers, next.schemaName || "") : [];
    return kind === "schema" && next.schemaName ? ["_id", ...schemaFieldNames(containers, next.schemaName).filter((name) => name !== "_id")] : [];
  };
  const available = source === "static" ? [] : sourceFields(source, binding);

  const parameterNames = useMemo(() => {
    if (source === "pipeline") return extractPipelineParams(container?.pipelines?.find((item) => item.name === binding.pipelineName) ?? null);
    if (source === "workflow") return extractWorkflowParams(container?.workflows?.find((item) => item.name === binding.workflowName) ?? null);
    return [];
  }, [binding.pipelineName, binding.workflowName, container, source]);

  const setOptions = (change: Partial<DashboardOptions>) =>
    setConfig((current) => ({ ...current, options: { ...current.options, ...change } }));

  /** Fills in likely fields for a source, or for a layout that has just been picked. */
  const suggest = (nextVariant: DashboardVariant, names: string[], base: DashboardOptions, schemaName?: string): Pick<DashboardBlockConfig, "fields" | "options"> => {
    const fields = guessFields(nextVariant, names);
    const taken = new Set(Object.values(fields));
    const plain = names.filter((name) => !name.startsWith("_") && !/id$|password/i.test(name));
    const next = { ...base };
    if (nextVariant === "chart") next.series = plain.filter((name) => !taken.has(name) && /total|amount|value|count|price|revenue|cost|quantity|tutar/i.test(name)).slice(0, 3).map((field) => ({ field }));
    if (nextVariant === "table") next.columns = plain.slice(0, 5).map((field) => ({ field }));
    if (nextVariant === "kanban") {
      // A field with fixed choices already knows its stages; otherwise they come from the records.
      const lane = containers.find((item) => item.schemaName === schemaName)?.fields.find((field) => field.name === fields.lane);
      if (lane?.enumList?.length) next.lanes = lane.enumList.map(String);
      else delete next.lanes;
    }
    return { fields, options: next };
  };

  const hasSampleTitle = title === DASHBOARD_SAMPLES[variant].title;

  const pickVariant = (next: DashboardVariant) => {
    setError("");
    if (next === variant) return;
    const sample = DASHBOARD_SAMPLES[next];
    // Sample titles follow the layout until someone types their own.
    if (!title || hasSampleTitle) setTitle(source === "static" || next === "hero" ? sample.title : "");
    if (source === "static" || next === "hero") setConfig(staticConfig(next));
    else setConfig({ variant: next, source, limit: config.limit, ...suggest(next, available, structuredClone(sample.options ?? {}), binding.schemaName) });
  };

  const pickSource = (next: DashboardSource) => {
    setError("");
    if (next === "static") {
      const sample = staticConfig(variant);
      setConfig({ ...sample, rows: config.rows?.length ? config.rows : sample.rows, options: { ...options, series: sample.options?.series, columns: sample.options?.columns } });
      return;
    }
    const nextBinding: DataBinding = { ...binding, kind: next, pipelineName: undefined, workflowName: undefined };
    setBinding(nextBinding);
    if (hasSampleTitle) setTitle("");
    setConfig({ variant, source: next, limit: config.limit ?? 100, ...suggest(variant, sourceFields(next, nextBinding), options, nextBinding.schemaName) });
  };

  const changeBinding = (change: Partial<DataBinding>) => {
    setError("");
    const next = { ...binding, ...change };
    setBinding(next);
    setConfig((current) => ({ ...current, ...suggest(variant, sourceFields(source, next), options, next.schemaName) }));
  };

  const rowColumns = variant === "table"
    ? cleanSeries(options.columns).map((item) => ({ key: item.field, label: item.label || item.field }))
    : [
        ...info.slots.map((slot) => ({ key: slot.key, label: slot.label })),
        ...(variant === "chart" ? cleanSeries(options.series).map((item) => ({ key: item.field, label: item.label || item.field })) : []),
      ];

  const staticFields = () => {
    if (variant !== "table") return identityFields(variant, config.rows ?? []);
    const status = config.fields?.status;
    return status ? { status } : {};
  };
  const current: DashboardBlockConfig = source === "static" ? { ...config, fields: staticFields() } : config;
  const preview = cleanDashboardConfig(current);

  const save = async () => {
    if (savingRef.current) return;
    const problem = dashboardProblem(current, binding, connected);
    if (problem) { setError(problem); return; }
    const next: ComponentBlock = {
      ...(editingComponent ?? {}),
      id: componentId,
      type: DASHBOARD_COMPONENT_TYPE as ComponentBlock["type"],
      title: title.trim(),
      order: editingComponent?.order || 1,
      props: { ...editingComponent?.props, dashboard: preview },
    };
    if (preview.source === "static") {
      if (!connected) delete next.dataBinding;
    } else {
      next.dataBinding = {
        kind: preview.source,
        schemaName: binding.schemaName,
        ...(preview.source === "pipeline" ? { pipelineName: binding.pipelineName } : {}),
        ...(preview.source === "workflow" ? { workflowName: binding.workflowName } : {}),
        ...(binding.params ? { params: binding.params } : {}),
        ...(Object.keys(binding.parameters ?? {}).length ? { parameters: binding.parameters } : {}),
      };
    }
    // Checked against the page as it will be, so broken parameters are caught here.
    const runtime = next as unknown as NonNullable<NonNullable<RuntimePageModel["sections"]>[number]["component"]>;
    const others = (page.sections ?? []).map((section) => ({
      ...section,
      cells: section.cells?.map((cell) => ({ ...cell, components: cell.components?.filter((item) => item.id !== componentId) })),
    }));
    const issue = validatePageBindings({ ...page, sections: [...others, { type: "component", component: runtime }] } as RuntimePageModel)
      .find((item) => item.componentId === componentId);
    if (issue) { setError(issue.message); return; }
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(next);
    } catch {
      setError("The block could not be saved. Try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const close = () => { if (!savingRef.current) onClose(); };
  const numeric = !["orgChart", "hero", "table", "feed"].includes(variant);

  return (
    <WorkspaceDialog
      open
      size="workspace"
      title={editingComponent ? "Edit dashboard block" : "Add dashboard block"}
      description="Pick a layout, then choose where its data comes from."
      onClose={close}
      bodyClassName="p-0 sm:p-0"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {error && <p role="alert" className="mr-auto text-sm text-ui-danger">{error}</p>}
          <Button variant="outline" onClick={close} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} loading={saving}>{editingComponent ? "Save block" : "Add block"}</Button>
        </div>
      }
    >
      <div className="grid min-h-full grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(24rem,32rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5 p-5 sm:p-6 lg:border-r lg:border-ui-border">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-ui-foreground">Layout</legend>
            <div className="grid gap-2 min-[400px]:grid-cols-2">
              {VARIANTS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === variant}
                  onClick={() => pickVariant(key)}
                  className={cn(
                    "rounded-ui-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus",
                    key === variant ? "border-ui-foreground bg-ui-surface-subtle" : "border-ui-border hover:border-ui-border-hover",
                  )}
                >
                  <span className="block text-sm font-medium text-ui-foreground">{DASHBOARD_VARIANTS[key].label}</span>
                  <span className="mt-0.5 block text-xs leading-4 text-ui-muted">{DASHBOARD_VARIANTS[key].description}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <Field label="Title" optionalLabel={variant === "hero" ? undefined : "optional"}>
            {({ controlId }) => <Input id={controlId} value={title} onChange={(event) => setTitle(event.target.value)} />}
          </Field>

          {variant !== "hero" && (
            <Group title="Data">
              {connected ? (
                <p className="rounded-ui-md border border-ui-border bg-ui-surface-subtle p-3 text-sm text-ui-muted">This block reads a page request. Change it under Component connections.</p>
              ) : (
                <>
                  <Field label="Source">
                    {({ controlId }) => (
                      <Select id={controlId} value={source} onChange={(event) => pickSource(event.target.value as DashboardSource)}>
                        {(Object.keys(SOURCES) as DashboardSource[]).map((key) => <option key={key} value={key}>{SOURCES[key]}</option>)}
                      </Select>
                    )}
                  </Field>
                  {source !== "static" && (
                    <Field label="Schema" required>
                      {({ controlId }) => (
                        <Select id={controlId} value={binding.schemaName ?? ""} onChange={(event) => changeBinding({ schemaName: event.target.value, pipelineName: undefined, workflowName: undefined })}>
                          <option value="">Choose a schema</option>
                          {containers.map((item) => <option key={item.schemaName} value={item.schemaName}>{item.schemaName}</option>)}
                        </Select>
                      )}
                    </Field>
                  )}
                  {source === "pipeline" && (
                    <Field label="Pipeline" required>
                      {({ controlId }) => (
                        <Select id={controlId} value={binding.pipelineName ?? ""} onChange={(event) => changeBinding({ pipelineName: event.target.value })}>
                          <option value="">Choose a pipeline</option>
                          {(container?.pipelines ?? []).filter((item) => item.isActive !== false).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                        </Select>
                      )}
                    </Field>
                  )}
                  {source === "workflow" && (
                    <Field label="Workflow" required>
                      {({ controlId }) => (
                        <Select id={controlId} value={binding.workflowName ?? ""} onChange={(event) => changeBinding({ workflowName: event.target.value })}>
                          <option value="">Choose a workflow</option>
                          {(container?.workflows ?? []).filter((item) => item.isActive !== false).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                        </Select>
                      )}
                    </Field>
                  )}
                </>
              )}

              {(source !== "static" || connected) && (
                <>
                  <datalist id={fieldListId}>{available.map((name) => <option key={name} value={name} />)}</datalist>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {info.slots.map((slot) => (
                      <Field key={slot.key} label={slot.label} required={slot.required}>
                        {({ controlId }) => (
                          <Input
                            id={controlId}
                            list={fieldListId}
                            placeholder="Field name"
                            value={config.fields?.[slot.key] ?? ""}
                            onChange={(event) => setConfig({ ...config, fields: { ...config.fields, [slot.key]: event.target.value } })}
                          />
                        )}
                      </Field>
                    ))}
                    {!connected && source !== "workflow" && (
                      <Field label="Rows to load" description="Up to 500">
                        {({ controlId, describedBy }) => <Input id={controlId} aria-describedby={describedBy} type="number" min={1} max={500} value={config.limit ?? 100} onChange={(event) => setConfig({ ...config, limit: Number(event.target.value) })} />}
                      </Field>
                    )}
                  </div>
                </>
              )}
              {variant === "chart" && <SeriesEditor title="Series" items={options.series ?? []} listId={fieldListId} onChange={(series) => setOptions({ series })} />}
              {variant === "table" && <SeriesEditor title="Columns" items={options.columns ?? []} listId={fieldListId} onChange={(columns) => setOptions({ columns })} />}
              {source === "static" && !connected && variant === "table" && (
                <Field label="Status column" optionalLabel="optional">
                  {({ controlId }) => (
                    <Select id={controlId} value={config.fields?.status ?? ""} onChange={(event) => setConfig({ ...config, fields: { status: event.target.value } })}>
                      <option value="">None</option>
                      {rowColumns.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
                    </Select>
                  )}
                </Field>
              )}
              {source === "static" && !connected && <RowsEditor columns={rowColumns} rows={config.rows ?? []} onChange={(rows) => setConfig({ ...config, rows })} />}
              {source !== "static" && !connected && (
                <details className="rounded-ui-md border border-ui-border p-3" open={parameterNames.length > 0 || undefined}>
                  <summary className="cursor-pointer text-sm font-medium text-ui-foreground">Filter with page values</summary>
                  <div className="mt-3">
                    <ParameterBindingsEditor
                      page={page}
                      componentId={componentId}
                      value={(binding.parameters ?? {}) as Record<string, RuntimeParameterBinding>}
                      detectedParameterNames={parameterNames}
                      onChange={(parameters) => setBinding({ ...binding, parameters: parameters as Record<string, ParameterBinding> })}
                    />
                  </div>
                </details>
              )}
            </Group>
          )}

          {!["feed", "orgChart", "table"].includes(variant) && (
            <Group title="Display">
              {variant === "chart" && (
                <Field label="Chart style">
                  {({ controlId }) => (
                    <Select id={controlId} value={options.chart ?? "line"} onChange={(event) => setOptions({ chart: event.target.value as DashboardOptions["chart"] })}>
                      <option value="line">Lines</option><option value="area">Areas</option><option value="bar">Bars</option><option value="stackedBar">Stacked bars</option>
                    </Select>
                  )}
                </Field>
              )}
              {numeric && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Text before numbers">{({ controlId }) => <Input id={controlId} maxLength={12} placeholder="$" value={options.prefix ?? ""} onChange={(event) => setOptions({ prefix: event.target.value })} />}</Field>
                  <Field label="Text after numbers">{({ controlId }) => <Input id={controlId} maxLength={12} placeholder="%" value={options.suffix ?? ""} onChange={(event) => setOptions({ suffix: event.target.value })} />}</Field>
                </div>
              )}
              {variant === "metrics" && <Switch label="Lower is better" description="Shows decreases as good news" checked={options.goodDirection === "down"} onCheckedChange={(checked) => setOptions({ goodDirection: checked ? "down" : "up" })} />}
              {variant === "progress" && <Switch label="Show as a funnel" description="Compares every row with the first one" checked={!!options.funnel} onCheckedChange={(funnel) => setOptions({ funnel })} />}
              {variant === "gauge" && <Field label="Text under the percentage">{({ controlId }) => <Input id={controlId} value={options.centerLabel ?? ""} onChange={(event) => setOptions({ centerLabel: event.target.value })} />}</Field>}
              {variant === "kanban" && (
                <>
                  <Field label="Stage order" description="Separate stages with commas. Empty stages are shown too.">
                    {({ controlId, describedBy }) => <LanesInput key={`${source}:${binding.schemaName ?? ""}`} id={controlId} describedBy={describedBy} lanes={options.lanes ?? []} onChange={(lanes) => setOptions({ lanes })} />}
                  </Field>
                  <Switch
                    label="Let people move cards"
                    description={source === "schema" ? "Saves the new stage on the record. Needs a text stage field and update access." : "Available when the source is Schema records"}
                    disabled={source !== "schema"}
                    checked={source === "schema" && !!options.allowMove}
                    onCheckedChange={(allowMove) => setOptions({ allowMove })}
                  />
                </>
              )}
              {variant === "hero" && (
                <>
                  <Field label="Subtitle">{({ controlId }) => <Input id={controlId} value={options.subtitle ?? ""} onChange={(event) => setOptions({ subtitle: event.target.value })} />}</Field>
                  <Field label="Icon name" description="For example truck, users, shield, cart, globe or zap">{({ controlId, describedBy }) => <Input id={controlId} aria-describedby={describedBy} value={options.icon ?? ""} onChange={(event) => setOptions({ icon: event.target.value })} />}</Field>
                  <fieldset className="min-w-0 space-y-2">
                    <legend className="mb-1.5 text-sm font-medium text-ui-foreground">Buttons</legend>
                    {(options.actions ?? []).map((action, index) => {
                      const update = (change: Partial<typeof action>) => setOptions({ actions: options.actions!.map((item, at) => (at === index ? { ...item, ...change } : item)) });
                      return (
                        <div key={index} className="flex items-center gap-2">
                          <Input aria-label={`Button ${index + 1} label`} placeholder="Label" value={action.label} onChange={(event) => update({ label: event.target.value })} />
                          <Input aria-label={`Button ${index + 1} link`} placeholder="/orders or https://…" value={action.href} onChange={(event) => update({ href: event.target.value })} />
                          <Button variant="icon" size="sm" aria-label={`Remove button ${index + 1}`} onClick={() => setOptions({ actions: options.actions!.filter((_, at) => at !== index) })}><FiTrash2 size={14} /></Button>
                        </div>
                      );
                    })}
                    <Button variant="ghost" size="sm" disabled={(options.actions ?? []).length >= 4} onClick={() => setOptions({ actions: [...(options.actions ?? []), { label: "", href: "/", primary: !options.actions?.length }] })}><FiPlus size={14} /> Add button</Button>
                  </fieldset>
                </>
              )}
              {(variant === "chart" || variant === "map") && (
                <Field label="Height (pixels)">{({ controlId }) => <Input id={controlId} type="number" min={140} max={800} value={options.height ?? (variant === "map" ? 320 : 240)} onChange={(event) => setOptions({ height: Math.min(800, Math.max(140, Number(event.target.value) || 240)) })} />}</Field>
              )}
            </Group>
          )}
        </div>

        <div className="min-w-0 bg-ui-page p-5 sm:p-6">
          <div className="lg:sticky lg:top-6">
            <p className="mb-3 text-xs text-ui-muted">
              {source === "static" ? "Preview" : "Preview with sample data"}. The live page uses its own theme.
            </p>
            <div aria-label="Block preview" role="region" className="min-w-0">
              <DashboardBlockView config={preview} rows={previewRows(preview)} title={title} />
            </div>
          </div>
        </div>
      </div>
    </WorkspaceDialog>
  );
}

/** Keeps commas and spaces while typing; the list is read from the text. */
function LanesInput({ id, describedBy, lanes, onChange }: { id: string; describedBy?: string; lanes: string[]; onChange: (lanes: string[]) => void }) {
  const [text, setText] = useState(lanes.join(", "));
  return <Input id={id} aria-describedby={describedBy} value={text} onChange={(event) => { setText(event.target.value); onChange(splitList(event.target.value)); }} />;
}
