import { lazy, Suspense, type ReactNode } from "react";
import { previewRows } from "../../dashboardBlocks/samples";
import type { ComponentBlock, DistributionBlocksConfig, InfoBlocksConfig } from "../../types/page";
import { dashboardConfigOf, humanize } from "./componentSummary";

const DashboardBlockView = lazy(() => import("../../dashboardBlocks/DashboardBlockView"));
const VisualSectionPreview = lazy(() => import("../../visualBuilder/VisualSectionPreview"));

const Bar = ({ className = "" }: { className?: string }) => (
  <span className={`block h-1.5 rounded-full bg-ui-foreground/10 ${className}`} />
);

const Label = ({ children }: { children: ReactNode }) => (
  <span className="block truncate text-[11px] font-medium text-ui-muted">{children}</span>
);

/** Several short words, never a template such as "{{value}}". */
const plain = (value: string | undefined, fallback: string) =>
  value && !value.includes("{{") ? value : fallback;

const Tiles = ({ labels }: { labels: string[] }) => (
  <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
    {labels.map((label, index) => (
      <div key={index} className="rounded-ui-md border border-ui-border bg-ui-surface p-3">
        <Label>{label}</Label>
        <span className="mt-2 block h-4 w-14 rounded bg-ui-foreground/15" />
        <Bar className="mt-2.5 w-20" />
      </div>
    ))}
  </div>
);

const Table = ({ headings, rows = 3 }: { headings: string[]; rows?: number }) => {
  const shown = headings.slice(0, 6);
  const template = { gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` };
  return (
    <div className="overflow-hidden rounded-ui-md border border-ui-border bg-ui-surface">
      <div className="grid gap-3 border-b border-ui-border bg-ui-surface-subtle px-3 py-2" style={template}>
        {shown.map((heading, index) => <Label key={index}>{heading}</Label>)}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="grid gap-3 border-b border-ui-border px-3 py-2.5 last:border-0" style={template}>
          {shown.map((_, index) => <Bar key={index} className={["w-3/4", "w-1/2", "w-2/3"][(row + index) % 3]} />)}
        </div>
      ))}
    </div>
  );
};

const GRID_LINES = <path d="M0 20H240M0 45H240M0 70H240" className="stroke-ui-border" vectorEffect="non-scaling-stroke" />;
const LINE = "M0 62C30 58 40 40 70 44S115 30 140 34S190 12 240 16";
const ink = "fill-ui-foreground/20";

const chartShape = (type: string): ReactNode => {
  switch (type) {
    case "lineChart":
    case "areaChart":
    case "bumpChart":
    case "streamChart":
      return (
        <>
          {GRID_LINES}
          {type !== "lineChart" && type !== "bumpChart" && <path d={`${LINE}V80H0Z`} className="fill-ui-foreground/10" />}
          <path d={LINE} fill="none" strokeWidth="2" className="stroke-ui-foreground/40" vectorEffect="non-scaling-stroke" />
        </>
      );
    case "scatterChart":
    case "circlePackingChart":
      return [[40, 55, 6], [75, 38, 9], [110, 52, 5], [135, 26, 11], [170, 42, 7], [205, 20, 8]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} className={ink} />
      ));
    case "pieChart":
    case "sunburstChart":
    case "radarChart":
      return (
        <g fill="none" strokeWidth="12">
          <circle cx="120" cy="40" r="28" className="stroke-ui-foreground/10" />
          <path d="M120 12A28 28 0 0 1 144 54" className="stroke-ui-foreground/40" />
          <path d="M142 57A28 28 0 0 1 98 57" className="stroke-ui-foreground/20" />
        </g>
      );
    case "heatmapChart":
    case "calendarChart":
    case "waffleChart":
    case "treemapChart":
      return Array.from({ length: 48 }, (_, index) => (
        <rect key={index} x={(index % 12) * 20 + 1} y={Math.floor(index / 12) * 20 + 1} width="18" height="18" rx="3"
          className="fill-ui-foreground" opacity={0.05 + ((index * 7) % 5) * 0.06} />
      ));
    case "funnelChart":
    case "sankeyChart":
      return [220, 170, 120, 70].map((width, index) => (
        <rect key={width} x={(240 - width) / 2} y={index * 20 + 2} width={width} height="16" rx="3" className={ink} />
      ));
    default:
      return (
        <>
          {GRID_LINES}
          {[34, 50, 28, 62, 44, 70, 56].map((height, index) => (
            <rect key={index} x={index * 34 + 8} y={80 - height} width="20" height={height} rx="3" className={ink} />
          ))}
        </>
      );
  }
};

const ROUND = new Set(["pieChart", "sunburstChart", "radarChart", "scatterChart", "circlePackingChart"]);

const Chart = ({ type }: { type: string }) => (
  <div className="rounded-ui-md border border-ui-border bg-ui-surface p-3">
    <svg viewBox="0 0 240 80" preserveAspectRatio={ROUND.has(type) ? "xMidYMid meet" : "none"} className="h-28 w-full">
      {chartShape(type)}
    </svg>
  </div>
);

const Form = ({ labels }: { labels: string[] }) => (
  <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3 rounded-ui-md border border-ui-border bg-ui-surface p-3">
    {labels.slice(0, 6).map((label, index) => (
      <div key={index}>
        <Label>{label}</Label>
        <span className="mt-1 block h-6 rounded border border-ui-border bg-ui-surface-subtle" />
      </div>
    ))}
  </div>
);

const TabRow = ({ titles }: { titles: string[] }) => (
  <div className="rounded-ui-md border border-ui-border bg-ui-surface">
    <div className="flex gap-4 overflow-hidden border-b border-ui-border px-3 pt-2">
      {titles.map((title, index) => (
        <span key={index} className={`truncate border-b-2 pb-1.5 text-[11px] font-medium ${index === 0 ? "border-ui-foreground text-ui-foreground" : "border-transparent text-ui-muted"}`}>
          {title}
        </span>
      ))}
    </div>
    <div className="space-y-2.5 p-3"><Bar className="w-2/3" /><Bar className="w-1/2" /><Bar className="w-3/5" /></div>
  </div>
);

const Lines = () => (
  <div className="space-y-2.5 rounded-ui-md border border-ui-border bg-ui-surface p-3">
    <Bar className="w-1/3" /><Bar className="w-3/4" /><Bar className="w-1/2" />
  </div>
);

/** A real preview can hold links and buttons, so it is made unreachable, and long ones fade out. */
const Clipped = ({ children }: { children: ReactNode }) => (
  <div
    ref={(node) => node?.setAttribute("inert", "")}
    className="max-h-72 overflow-hidden [mask-image:linear-gradient(to_bottom,black_15rem,transparent_18rem)]"
  >
    <Suspense fallback={<Lines />}>{children}</Suspense>
  </div>
);

function sketchOf(component: ComponentBlock): ReactNode {
  const dashboard = dashboardConfigOf(component);
  if (dashboard) {
    return <Clipped><DashboardBlockView config={dashboard} rows={previewRows(dashboard)} title={component.title} /></Clipped>;
  }
  switch (component.type) {
    case "table": {
      const headings = (component.table?.columns ?? []).map((column) => column.displayName || humanize(column.field));
      return <Table headings={headings.length ? headings : ["Column", "Column", "Column"]} />;
    }
    case "relationMatrix":
      return <Table headings={[humanize(component.relationMatrix?.rowSchemaName || "Rows"), "", "", ""]} />;
    case "infoBlocks": {
      const config = component.props?.infoBlocks as InfoBlocksConfig | undefined;
      const items = config?.isDynamic ? [] : config?.items ?? [];
      return <Tiles labels={items.length ? items.map((item) => plain(item.title, "Value")) : ["Value", "Value", "Value"]} />;
    }
    case "distributionBlocks": {
      const config = component.props?.distributionBlocks as DistributionBlocksConfig | undefined;
      const items = config?.isDynamic ? [] : config?.items ?? [];
      return <Tiles labels={items.length ? items.map((item) => plain(item.label, "Share")) : ["Share", "Share", "Share"]} />;
    }
    case "form": {
      const fields = (component.form?.fields ?? []).map((field) => field.label || humanize(field.formKey));
      return <Form labels={fields.length ? fields : ["Field", "Field"]} />;
    }
    case "tabPanel":
      return <TabRow titles={component.tabs?.length ? component.tabs.map((tab) => tab.title || "Tab") : ["Tab"]} />;
    case "custom":
      return component.props?.visualBuilder ? <Clipped><VisualSectionPreview component={component} /></Clipped> : <Lines />;
    case "text":
      return <Lines />;
    default:
      return <Chart type={component.type} />;
  }
}

/** Shows roughly what a component will look like. Decorative: its name and data are given as text beside it. */
export function ComponentSketch({ component }: { component: ComponentBlock }) {
  return <div aria-hidden="true" data-testid="component-sketch" className="pointer-events-none select-none">{sketchOf(component)}</div>;
}
