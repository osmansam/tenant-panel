import type { ComponentBlock, GridCell, GridSection } from "../types/page";
import { createRuntimeId } from "../utils/pageBindings";
import { DASHBOARD_SAMPLES, staticConfig } from "./samples";
import { DASHBOARD_COMPONENT_TYPE, type DashboardOptions, type DashboardRow, type DashboardVariant } from "./types";

interface Placed {
  variant: DashboardVariant;
  title?: string;
  at: [row: number, column: number, span?: number];
  rows?: DashboardRow[];
  options?: DashboardOptions;
  /** Table only: the column shown as a coloured status. */
  status?: string;
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  columns: number;
  blocks: Placed[];
}

const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const DASHBOARD_TEMPLATES: DashboardTemplate[] = [
  {
    id: "operations", name: "Operations overview", description: "Banner, key numbers, trend, alerts and recent orders", columns: 3,
    blocks: [
      { variant: "hero", at: [1, 1, 3] },
      { variant: "metrics", at: [2, 1, 3] },
      { variant: "chart", at: [3, 1, 2] },
      { variant: "feed", at: [3, 3] },
      { variant: "table", at: [4, 1, 2] },
      {
        variant: "progress", title: "Routes today", at: [4, 3], options: {},
        rows: [
          { label: "Route A", value: 92, status: "On time" }, { label: "Route B", value: 61, status: "Delayed" },
          { label: "Route C", value: 78, status: "On time" }, { label: "Route D", value: 24, status: "At risk" },
        ],
      },
    ],
  },
  {
    id: "sales", name: "Sales pipeline", description: "Deals by stage with totals, conversion and revenue", columns: 2,
    blocks: [
      {
        variant: "metrics", at: [1, 1, 2],
        rows: [
          { label: "Pipeline value", value: "$172.5k", delta: 8.3, caption: "this quarter", icon: "dollar" },
          { label: "Win rate", value: "31%", delta: 2.1, caption: "this quarter", icon: "target" },
          { label: "Average deal", value: "$28.8k", delta: -1.4, caption: "this quarter", icon: "trend" },
          { label: "Open deals", value: 38, delta: 4, caption: "this quarter", icon: "activity" },
        ],
      },
      { variant: "kanban", at: [2, 1, 2] },
      { variant: "chart", title: "Booked revenue", at: [3, 1], options: { chart: "bar", prefix: "$", series: [{ field: "revenue", label: "Revenue" }] } },
      { variant: "progress", at: [3, 2] },
    ],
  },
  {
    id: "security", name: "Security desk", description: "Severity counts, open findings and scan health", columns: 3,
    blocks: [
      {
        variant: "metrics", at: [1, 1, 3], options: { goodDirection: "down" },
        rows: [
          { label: "Critical", value: 7, delta: -22, caption: "vs last week", icon: "alert", status: "Critical" },
          { label: "Medium", value: 41, delta: 6, caption: "vs last week", icon: "shield", status: "Medium" },
          { label: "Resolved", value: 186, caption: "in 30 days", icon: "check", status: "Resolved" },
          { label: "Time to fix", value: "2.4 days", delta: -11, caption: "vs last week", icon: "clock" },
        ],
      },
      {
        variant: "table", title: "Open findings", status: "severity", at: [2, 1, 2],
        rows: [
          { id: "SEC-311", finding: "Outdated TLS setting", asset: "api-gateway", severity: "Critical" },
          { id: "SEC-309", finding: "Public storage bucket", asset: "assets-eu", severity: "High" },
          { id: "SEC-304", finding: "Unused admin account", asset: "identity", severity: "Medium" },
          { id: "SEC-298", finding: "Missing rate limit", asset: "billing", severity: "Medium" },
          { id: "SEC-290", finding: "Verbose error page", asset: "storefront", severity: "Low" },
        ],
        options: { columns: [{ field: "id", label: "ID" }, { field: "finding", label: "Finding" }, { field: "asset", label: "Asset" }, { field: "severity", label: "Severity" }] },
      },
      {
        variant: "gauge", title: "Scan results", at: [2, 3], options: { centerLabel: "passing" },
        rows: [{ label: "Passing", value: 428, status: "Healthy" }, { label: "Warnings", value: 63, status: "Warning" }, { label: "Failing", value: 21, status: "Failed" }],
      },
      {
        variant: "chart", title: "Findings opened this week", at: [3, 1, 3],
        rows: week.map((x, i) => ({ x, critical: [2, 1, 3, 0, 1, 0, 0][i], medium: [6, 8, 5, 9, 7, 2, 4][i], low: [4, 6, 3, 5, 8, 1, 2][i] })),
        options: { chart: "stackedBar", series: [{ field: "critical", label: "Critical" }, { field: "medium", label: "Medium" }, { field: "low", label: "Low" }] },
      },
    ],
  },
  {
    id: "inventory", name: "Inventory health", description: "Stock levels, demand and items to reorder", columns: 3,
    blocks: [
      {
        variant: "metrics", at: [1, 1, 3],
        rows: [
          { label: "Healthy items", value: 612, caption: "above reorder point", icon: "check", status: "Healthy" },
          { label: "Low stock", value: 248, caption: "reorder soon", icon: "package", status: "Low stock" },
          { label: "Out of stock", value: 143, caption: "losing sales", icon: "alert", status: "Out of stock" },
        ],
      },
      {
        variant: "chart", title: "Units sold by channel", at: [2, 1, 2],
        rows: week.map((x, i) => ({ x, store: [120, 132, 128, 140, 168, 210, 190][i], online: [80, 92, 101, 98, 121, 134, 142][i], wholesale: [60, 58, 63, 61, 70, 32, 28][i] })),
        options: { chart: "line", series: [{ field: "store", label: "Store" }, { field: "online", label: "Online" }, { field: "wholesale", label: "Wholesale" }] },
      },
      { variant: "gauge", at: [2, 3] },
      {
        variant: "progress", title: "Stock against target", at: [3, 1, 3], options: {},
        rows: [
          { label: "Ceramic mugs", value: 14, max: 120, caption: "14 of 120", status: "Low stock" },
          { label: "Linen napkins", value: 96, max: 150, caption: "96 of 150", status: "Healthy" },
          { label: "Oak trays", value: 0, max: 40, caption: "0 of 40", status: "Out of stock" },
        ],
      },
    ],
  },
  {
    id: "people", name: "People", description: "Reporting lines, headcount and recent changes", columns: 3,
    blocks: [
      {
        variant: "metrics", at: [1, 1, 3],
        rows: [
          { label: "Headcount", value: 148, delta: 3.5, caption: "this quarter", icon: "users" },
          { label: "Open roles", value: 9, caption: "4 in final round", icon: "target" },
          { label: "Average tenure", value: "2.9 years", caption: "all teams", icon: "clock" },
        ],
      },
      { variant: "orgChart", at: [2, 1, 2] },
      {
        variant: "feed", title: "Recent changes", at: [2, 3],
        rows: [
          { title: "Priya Nair now leads Platform", caption: "Engineering", time: "Today", status: "Active", badge: "Promotion" },
          { title: "Tom Becker joined Mobile", caption: "Engineering", time: "Mon", status: "New", badge: "New hire" },
          { title: "Ines Costa is on leave", caption: "Operations", time: "Fri", status: "Pending", badge: "Leave" },
        ],
      },
    ],
  },
  {
    id: "events", name: "Live events", description: "Where things happen, with a running event list", columns: 3,
    blocks: [
      { variant: "map", at: [1, 1, 2], options: { height: 380 } },
      {
        variant: "feed", title: "Latest events", at: [1, 3],
        rows: [
          { title: "Santiago, Chile", caption: "Depth 42 km", time: "2 min ago", status: "Critical", badge: "6.4" },
          { title: "Tokyo, Japan", caption: "Depth 60 km", time: "19 min ago", status: "High", badge: "5.8" },
          { title: "Jakarta, Indonesia", caption: "Depth 11 km", time: "1 h ago", status: "Medium", badge: "5.1" },
          { title: "Izmir, Türkiye", caption: "Depth 8 km", time: "3 h ago", status: "Medium", badge: "4.1" },
          { title: "Los Angeles, USA", caption: "Depth 6 km", time: "5 h ago", status: "Low", badge: "3.2" },
        ],
      },
    ],
  },
];

/** A new copy every time, so the same template can be added more than once. */
export const buildTemplateSection = (template: DashboardTemplate): GridSection => ({
  columns: template.columns,
  gap: 16,
  cells: template.blocks.map((block): GridCell => {
    const sample = DASHBOARD_SAMPLES[block.variant];
    const config = staticConfig(block.variant, block.rows, block.options);
    if (block.status) config.fields = { status: block.status };
    return {
      id: `cell-${crypto.randomUUID()}`,
      row: block.at[0],
      column: block.at[1],
      ...(block.at[2] ? { colSpan: block.at[2] } : {}),
      components: [{
        id: createRuntimeId("cmp"),
        type: DASHBOARD_COMPONENT_TYPE as ComponentBlock["type"],
        title: block.title ?? sample.title,
        order: 1,
        props: { dashboard: config },
      }],
    };
  }),
});

const WIDE = new Set<DashboardVariant>(["hero", "metrics", "kanban"]);

/** Places a block after the last one, giving full width to blocks that need it. */
export const appendDashboardCell = (section: GridSection, component: ComponentBlock): GridSection => {
  const variant = component.props?.dashboard?.variant as DashboardVariant;
  const last = Math.max(0, ...section.cells.map((cell) => cell.row + (cell.rowSpan || 1) - 1));
  const used = Math.max(0, ...section.cells
    .filter((cell) => cell.row + (cell.rowSpan || 1) - 1 === last)
    .map((cell) => cell.column + (cell.colSpan || 1) - 1));
  const wide = WIDE.has(variant) && section.columns > 1;
  const fits = !wide && last > 0 && used < section.columns;
  const cell: GridCell = {
    id: `cell-${crypto.randomUUID()}`,
    row: fits ? last : last + 1,
    column: fits ? used + 1 : 1,
    ...(wide ? { colSpan: section.columns } : {}),
    components: [component],
  };
  return { ...section, cells: [...section.cells, cell] };
};
