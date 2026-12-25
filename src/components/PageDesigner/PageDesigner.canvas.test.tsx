// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ComponentBlock, GridSection } from "../../types/page";
import { componentName, componentTypeLabel, sectionName } from "./componentSummary";
import { nextCellPosition, openSlots } from "./gridSlots";
import { PageDesigner } from "./PageDesigner";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../utils/api/container", async (original) => ({
  ...await original<typeof import("../../utils/api/container")>(),
  useGetContainers: () => [],
}));
vi.mock("./CellExcelUploadModal", () => ({ CellExcelUploadModal: () => null }));

const metrics: ComponentBlock = {
  id: "metrics", type: "infoBlocks",
  dataBinding: { kind: "pipeline", schemaName: "learners", pipelineName: "learner-metrics" },
};
const chart: ComponentBlock = { id: "chart", type: "lineChart", title: "Scores" };
const cell = (id: string, row: number, column: number, components: ComponentBlock[] = [], colSpan = 1, rowSpan = 1) =>
  ({ id, row, column, colSpan, rowSpan, components });

describe("names shown in the page editor", () => {
  it("uses the title, then the data source, then the type", () => {
    expect(componentName(chart)).toBe("Scores");
    expect(componentName(metrics)).toBe("Learner metrics");
    expect(componentName({ id: "x", type: "heatmapChart" })).toBe("Heatmap chart");
    expect(componentName({ id: "x", type: "tabPanel", tabs: [{ title: "Plans", components: [] }, { title: "Catalogue", components: [] }] })).toBe("Plans / Catalogue");
    expect(componentTypeLabel({ id: "x", type: "barChart" })).toBe("Bar chart");
  });
  it("describes a section by what is in it", () => {
    expect(sectionName({ columns: 1, cells: [] })).toBe("Empty section");
    expect(sectionName({ columns: 1, cells: [cell("a", 1, 1, [metrics, chart, { ...chart, id: "c" }])] })).toBe("Learner metrics, Scores +1");
  });
});

describe("free places in the grid", () => {
  it("never puts a new cell on top of one that spans columns or rows", () => {
    const section: GridSection = { columns: 3, cells: [cell("a", 1, 1, [], 2), cell("b", 1, 3)] };
    expect(openSlots(section)).toEqual([]);
    expect(nextCellPosition(section)).toEqual({ row: 2, column: 1 });
    expect(nextCellPosition({ columns: 3, cells: [cell("a", 1, 1, [], 2)] })).toEqual({ row: 1, column: 3 });
    expect(nextCellPosition({ columns: 1, cells: [cell("a", 1, 1, [], 1, 3)] })).toEqual({ row: 4, column: 1 });
  });
});

function Harness({ initial }: { initial: GridSection[] }) {
  const [sections, setSections] = useState(initial);
  return <><PageDesigner sections={sections} onChange={setSections} /><output>{JSON.stringify(sections)}</output></>;
}

describe("page canvas", () => {
  it("names sections by content, sketches components and fills a free place", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ columns: 2, gap: 16, cells: [cell("a", 1, 1, [metrics])] }]} />);
    const nav = screen.getByRole("navigation", { name: "Page structure" });
    await user.click(within(nav).getByRole("button", { name: /^Section 1, Learner metrics/ }));
    expect(screen.getByRole("button", { name: "Edit Learner metrics" })).toBeInTheDocument();
    expect(screen.getByTestId("component-sketch")).toHaveAttribute("aria-hidden", "true");
    await user.click(screen.getByRole("button", { name: "Add cell at 1,2" }));
    expect(screen.getByRole("button", { name: "Select cell 1,2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add cell at 1,2" })).not.toBeInTheDocument();
  });

  it("clearing the gap stores zero instead of an invalid number", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ columns: 1, gap: 16, cells: [] }]} />);
    await user.click(screen.getByRole("button", { name: /^Section 1,/ }));
    await user.clear(screen.getByRole("spinbutton", { name: "Gap (pixels)" }));
    expect(screen.getByRole("status")).toHaveTextContent('"gap":0');
  });
});
