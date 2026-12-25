import type { DataBinding } from "../types/page";
import {
  DASHBOARD_VARIANTS, safeHref,
  type DashboardBlockConfig, type DashboardOptions, type DashboardSeries,
} from "./types";

const NUMBER_SLOTS = new Set(["value", "max", "delta", "amount", "lat", "lng"]);

/** "120" becomes a number; codes such as "007" and text such as "$1.2m" stay as typed. */
export const typedValue = (value: unknown, numeric: boolean): unknown => {
  if (typeof value !== "string" || !value.trim()) return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) && (numeric || String(parsed) === value.trim()) ? parsed : value;
};

export const cleanSeries = (items: DashboardSeries[] = []) =>
  items.filter((item) => item.field.trim()).map((item) => ({ field: item.field.trim(), ...(item.label?.trim() ? { label: item.label.trim() } : {}) }));

export const cleanDashboardConfig = (config: DashboardBlockConfig): DashboardBlockConfig => {
  const numeric = new Set([...NUMBER_SLOTS, ...(config.options?.series ?? []).map((item) => item.field)]);
  const options: DashboardOptions = { ...config.options };
  if (options.series) options.series = cleanSeries(options.series);
  if (options.columns) options.columns = cleanSeries(options.columns);
  if (options.actions) options.actions = options.actions.filter((action) => action.label.trim());
  const next: DashboardBlockConfig = {
    variant: config.variant,
    source: config.variant === "hero" ? "static" : config.source,
    fields: Object.fromEntries(Object.entries(config.fields ?? {}).filter(([, field]) => field.trim()).map(([slot, field]) => [slot, field.trim()])),
    options,
  };
  if (next.source === "static") {
    next.rows = (config.rows ?? [])
      .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typedValue(value, numeric.has(key))])))
      .filter((row) => Object.values(row).some((value) => value !== "" && value !== undefined));
  } else {
    next.limit = Math.min(500, Math.max(1, Math.round(Number(config.limit)) || 100));
  }
  return next;
};

/** The first thing that still needs filling in, or "" when the block is ready. */
export const dashboardProblem = (config: DashboardBlockConfig, binding: DataBinding, connected = false): string => {
  if (config.variant === "hero") {
    const bad = (config.options?.actions ?? []).find((action) => action.label.trim() && !safeHref(action.href));
    return bad ? `The link for "${bad.label}" must start with / or https://` : "";
  }
  if (!connected && config.source !== "static") {
    if (!binding.schemaName) return "Choose a schema.";
    if (config.source === "pipeline" && !binding.pipelineName) return "Choose a pipeline.";
    if (config.source === "workflow" && !binding.workflowName) return "Choose a workflow.";
  }
  const missing = DASHBOARD_VARIANTS[config.variant].slots.find((slot) => slot.required && !config.fields?.[slot.key]?.trim());
  if (missing) return `Choose a field for "${missing.label}".`;
  if (config.variant === "chart" && !cleanSeries(config.options?.series).length) return "Add at least one series.";
  if (config.variant === "table" && !cleanSeries(config.options?.columns).length) return "Add at least one column.";
  return "";
};
