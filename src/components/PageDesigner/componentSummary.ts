import { DASHBOARD_COMPONENT_TYPE, DASHBOARD_VARIANTS, type DashboardBlockConfig } from "../../dashboardBlocks/types";
import type { ComponentBlock, GridSection } from "../../types/page";
import { CHART_TYPES } from "./designerConstants";

const TYPE_LABELS: Record<string, string> = {
  table: "Table",
  relationMatrix: "Relation matrix",
  tabPanel: "Tabs",
  form: "Form",
  text: "Text",
  custom: "Custom component",
  infoBlocks: "Info blocks",
  distributionBlocks: "Distribution blocks",
};

export const dashboardConfigOf = (component: ComponentBlock): DashboardBlockConfig | undefined => {
  const config = component.props?.dashboard as DashboardBlockConfig | undefined;
  return (component.type as string) === DASHBOARD_COMPONENT_TYPE && config && DASHBOARD_VARIANTS[config.variant]
    ? config
    : undefined;
};

/** "learner-metrics", "learner_metrics" and "learnerMetrics" all read as "Learner metrics". */
export const humanize = (value: string): string => {
  const text = value.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[-_\s]+/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
};

export const componentTypeLabel = (component: ComponentBlock): string => {
  const dashboard = dashboardConfigOf(component);
  if (dashboard) return DASHBOARD_VARIANTS[dashboard.variant].label;
  if (component.type === "custom" && component.props?.visualBuilder) return "Visual component";
  const chart = CHART_TYPES.find((item) => item.value === component.type)?.label;
  if (chart) return /chart$/i.test(chart) ? chart.replace("Chart", "chart") : `${chart} chart`;
  return TYPE_LABELS[component.type] ?? humanize(component.type);
};

/** The title people gave it, or the most telling thing we know about it. */
export const componentName = (component: ComponentBlock): string => {
  const { dataBinding } = component;
  return (
    component.title?.trim() ||
    component.form?.title?.trim() ||
    component.tabs?.map((tab) => tab.title?.trim()).filter(Boolean).join(" / ") ||
    humanize(dataBinding?.pipelineName || dataBinding?.workflowName || dataBinding?.schemaName || "") ||
    componentTypeLabel(component)
  );
};

export const sectionName = (section: GridSection): string => {
  const names = section.cells.flatMap((cell) => cell.components).map(componentName);
  if (names.length === 0) return "Empty section";
  return names.length > 2 ? `${names[0]}, ${names[1]} +${names.length - 2}` : names.join(", ");
};
