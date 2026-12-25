import {
  DASHBOARD_VARIANTS, type DashboardBlockConfig, type DashboardOptions, type DashboardRow, type DashboardVariant,
} from "./types";

interface Sample { title: string; rows: DashboardRow[]; options?: DashboardOptions }

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"];

export const DASHBOARD_SAMPLES: Record<DashboardVariant, Sample> = {
  metrics: {
    title: "",
    rows: [
      { label: "Revenue", value: "$128,400", delta: 12.4, caption: "vs last month", trend: "82,88,85,96,102,110,118,128", icon: "dollar" },
      { label: "New customers", value: 342, delta: 5.1, caption: "vs last month", trend: "24,28,31,29,35,38,36,41", icon: "users" },
      { label: "Open orders", value: 87, delta: -3.2, caption: "vs last month", trend: "98,95,97,92,90,91,88,87", icon: "cart" },
      { label: "On-time delivery", value: "96.2%", delta: 1.8, caption: "vs last month", trend: "91,92,92,93,94,95,96,96", icon: "truck" },
    ],
  },
  chart: {
    title: "Revenue and cost",
    rows: months.map((x, index) => ({ x, revenue: [42, 48, 45, 56, 61, 68, 72, 81][index] * 1000, cost: [31, 33, 34, 38, 40, 43, 44, 48][index] * 1000 })),
    options: { chart: "area", prefix: "$", series: [{ field: "revenue", label: "Revenue" }, { field: "cost", label: "Cost" }] },
  },
  table: {
    title: "Recent orders",
    rows: [
      { order: "ORD-1042", customer: "Acme Corp", total: 2480, status: "Paid" },
      { order: "ORD-1041", customer: "Northwind", total: 1120, status: "Pending" },
      { order: "ORD-1040", customer: "Globex", total: 860, status: "Overdue" },
      { order: "ORD-1039", customer: "Initech", total: 3310, status: "Paid" },
      { order: "ORD-1038", customer: "Umbrella", total: 540, status: "Draft" },
    ],
    options: { columns: [{ field: "order", label: "Order" }, { field: "customer", label: "Customer" }, { field: "total", label: "Total" }, { field: "status", label: "Status" }] },
  },
  kanban: {
    title: "Sales pipeline",
    rows: [
      { lane: "Qualified", title: "Acme rollout", amount: 24000, person: "Dana Reyes", tag: "Enterprise", caption: "Demo booked" },
      { lane: "Qualified", title: "Hooli pilot", amount: 9500, person: "Sam Ortiz", tag: "Startup", caption: "New lead" },
      { lane: "Proposal", title: "Globex renewal", amount: 41000, person: "Ari Chen", tag: "Renewal", caption: "Sent Monday" },
      { lane: "Negotiation", title: "Initech upgrade", amount: 18200, person: "Dana Reyes", tag: "Mid-market", caption: "Legal review" },
      { lane: "Negotiation", title: "Stark expansion", amount: 67000, person: "Kim Novak", tag: "Enterprise", caption: "Final terms" },
      { lane: "Won", title: "Wayne support plan", amount: 12800, person: "Ari Chen", tag: "Renewal", caption: "Signed" },
    ],
    options: { prefix: "$", lanes: ["Qualified", "Proposal", "Negotiation", "Won"] },
  },
  progress: {
    title: "Activation funnel",
    rows: [
      { label: "Signed up", value: 4820 }, { label: "Created a project", value: 3560 },
      { label: "Invited a teammate", value: 1940 }, { label: "Upgraded", value: 690 },
    ],
    options: { funnel: true },
  },
  feed: {
    title: "Alerts",
    rows: [
      { title: "Refrigerated truck 12 is delayed", caption: "Route B, 35 minutes behind", time: "4 min ago", status: "Delayed" },
      { title: "Stock is low: ceramic mugs", caption: "14 left in the main warehouse", time: "18 min ago", status: "Low stock" },
      { title: "Payment failed for ORD-1040", caption: "Card was declined", time: "1 h ago", status: "Failed" },
      { title: "Nightly import finished", caption: "2,310 records updated", time: "6 h ago", status: "Completed" },
    ],
  },
  gauge: {
    title: "Stock health",
    rows: [
      { label: "In stock", value: 612, status: "In stock" }, { label: "Low stock", value: 248, status: "Low stock" },
      { label: "Out of stock", value: 143, status: "Out of stock" },
    ],
    options: { centerLabel: "healthy" },
  },
  orgChart: {
    title: "Team",
    rows: [
      { id: "1", parent: "", title: "Maya Lindholm", caption: "Chief executive" },
      { id: "2", parent: "1", title: "Jonas Park", caption: "Engineering" },
      { id: "3", parent: "1", title: "Leila Haddad", caption: "Operations" },
      { id: "4", parent: "2", title: "Priya Nair", caption: "Platform" },
      { id: "5", parent: "2", title: "Tom Becker", caption: "Mobile" },
      { id: "6", parent: "3", title: "Ines Costa", caption: "Logistics" },
    ],
  },
  map: {
    title: "Events by location",
    rows: [
      { lat: 35.7, lng: 139.7, label: "Tokyo", value: 5.8, status: "High" },
      { lat: -33.4, lng: -70.7, label: "Santiago", value: 6.4, status: "Critical" },
      { lat: 38.4, lng: 27.1, label: "Izmir", value: 4.1, status: "Medium" },
      { lat: 34, lng: -118.2, label: "Los Angeles", value: 3.2, status: "Low" },
      { lat: -6.2, lng: 106.8, label: "Jakarta", value: 5.1, status: "Medium" },
    ],
  },
  hero: {
    title: "Good morning, operations team",
    rows: [],
    options: { subtitle: "Three deliveries need attention before noon.", icon: "truck", actions: [{ label: "View routes", href: "/", primary: true }] },
  },
};

export const identityFields = (variant: DashboardVariant, rows: DashboardRow[]): Record<string, string> =>
  Object.fromEntries(
    DASHBOARD_VARIANTS[variant].slots
      .filter((slot) => slot.required || rows.some((row) => Object.hasOwn(row, slot.key)))
      .map((slot) => [slot.key, slot.key]),
  );

export const staticConfig = (variant: DashboardVariant, rows = DASHBOARD_SAMPLES[variant].rows, options = DASHBOARD_SAMPLES[variant].options): DashboardBlockConfig => ({
  variant,
  source: "static",
  rows: structuredClone(rows),
  fields: identityFields(variant, rows),
  options: structuredClone(options ?? {}),
});

const FIELD_HINTS: Record<string, string[]> = {
  label: ["label", "name", "title", "product", "customer", "category", "ad"],
  title: ["title", "name", "subject", "product", "customer", "message", "ad"],
  value: ["value", "total", "count", "amount", "quantity", "score", "price", "stock", "tutar"],
  amount: ["amount", "total", "value", "price", "budget", "tutar"],
  max: ["max", "target", "goal", "capacity"],
  delta: ["delta", "change", "growth"],
  trend: ["trend", "history"],
  status: ["status", "state", "severity", "priority", "durum"],
  lane: ["stage", "status", "state", "phase", "durum"],
  person: ["owner", "assignee", "user", "manager", "person"],
  tag: ["tag", "category", "type", "priority"],
  badge: ["badge", "severity", "type"],
  caption: ["description", "note", "role", "department", "comment"],
  time: ["createdat", "date", "time", "updatedat"],
  x: ["month", "date", "day", "week", "createdat", "name", "category"],
  id: ["_id", "id"],
  parent: ["parent", "parentid", "manager", "managerid", "reportsto"],
  lat: ["lat", "latitude"],
  lng: ["lng", "lon", "longitude"],
  icon: ["icon"],
};

/** Suggests a field for each slot by name; exact names win over partial ones. */
export const guessFields = (variant: DashboardVariant, available: string[]): Record<string, string> => {
  const used = new Set<string>();
  const result: Record<string, string> = {};
  for (const slot of DASHBOARD_VARIANTS[variant].slots) {
    const hints = FIELD_HINTS[slot.key] ?? [];
    const free = available.filter((name) => !used.has(name));
    const match =
      hints.map((hint) => free.find((name) => name.toLowerCase() === hint)).find(Boolean) ??
      (slot.required && slot.key !== "id"
        ? hints.filter((hint) => hint.length > 3).map((hint) => free.find((name) => name.toLowerCase().includes(hint))).find(Boolean)
        : undefined);
    if (match) {
      used.add(match);
      result[slot.key] = match;
    }
  }
  return result;
};

/** Sample rows renamed to the chosen fields, so the preview works before any data is loaded. */
export const previewRows = (config: DashboardBlockConfig): DashboardRow[] => {
  if (config.source === "static") return config.rows ?? [];
  const sample = DASHBOARD_SAMPLES[config.variant];
  return sample.rows.map((row, index) => {
    const result: DashboardRow = {};
    (config.options?.columns ?? []).forEach((column, position) => {
      result[column.field] = Object.values(row)[position % 3];
    });
    (config.options?.series ?? []).forEach((series, position) => {
      result[series.field] = Math.round((40 + index * 5 + ((index * 7 + position * 11) % 13)) / (position + 1));
    });
    for (const [slot, field] of Object.entries(config.fields ?? {})) if (field) result[field] = row[slot];
    return result;
  });
};
