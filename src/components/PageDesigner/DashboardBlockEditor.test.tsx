// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DASHBOARD_TEMPLATES, appendDashboardCell, buildTemplateSection } from "../../dashboardBlocks/templates";
import { cleanDashboardConfig, dashboardProblem, typedValue } from "../../dashboardBlocks/config";
import { guessFields, staticConfig } from "../../dashboardBlocks/samples";
import type { DashboardBlockConfig } from "../../dashboardBlocks/types";
import type { ComponentBlock } from "../../types/page";
import type { ContainerModel } from "../../utils/api/container";
import { DashboardBlockEditor } from "./DashboardBlockEditor";
import { PageDesigner } from "./PageDesigner";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../utils/api/container", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/api/container")>()),
  useGetContainers: () => [],
}));
vi.mock("./CellExcelUploadModal", () => ({ CellExcelUploadModal: () => null }));

const containers = [{
  schemaName: "orders",
  fields: [{ name: "customer", type: "string" }, { name: "status", type: "string", enumList: ["Open", "Done"] }, { name: "total", type: "number" }],
}] as unknown as ContainerModel[];
const block = (variant: DashboardBlockConfig["variant"]) =>
  ({ id: "cmp_1", type: "dashboard", props: { dashboard: staticConfig(variant) } }) as unknown as ComponentBlock;

describe("dashboard config", () => {
  it("turns typed numbers into numbers without changing codes", () => {
    expect(typedValue("120", false)).toBe(120);
    expect(typedValue("007", false)).toBe("007");
    expect(typedValue("$1.2m", true)).toBe("$1.2m");
    const clean = cleanDashboardConfig({ variant: "chart", source: "static", fields: { x: "x" }, rows: [{ x: "Jan", sales: "12.50" }, { x: "" }], options: { series: [{ field: " sales " }, { field: "" }] } });
    expect(clean.rows).toEqual([{ x: "Jan", sales: "12.50" }]);
    expect(clean.options?.series).toEqual([{ field: "sales" }]);
  });

  it("names the first thing that is missing", () => {
    const config: DashboardBlockConfig = { variant: "kanban", source: "schema", fields: {} };
    expect(dashboardProblem(config, { kind: "schema" })).toBe("Choose a schema.");
    expect(dashboardProblem(config, { kind: "schema", schemaName: "orders" })).toContain("Stage");
    expect(dashboardProblem({ variant: "hero", source: "static", options: { actions: [{ label: "Go", href: "javascript:alert(1)" }] } }, { kind: "schema" })).toContain("Go");
    expect(dashboardProblem(staticConfig("hero"), { kind: "schema" })).toBe("");
  });

  it("suggests each field once", () => {
    expect(guessFields("kanban", ["_id", "customer", "status", "total"])).toEqual({ lane: "status", title: "customer", amount: "total" });
  });
});

describe("dashboard templates", () => {
  it("creates complete blocks with new ids each time", () => {
    for (const template of DASHBOARD_TEMPLATES) {
      const first = buildTemplateSection(template);
      const second = buildTemplateSection(template);
      const ids = [...first.cells, ...second.cells].flatMap((cell) => [cell.id, cell.components[0].id]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const cell of first.cells) {
        expect(dashboardProblem(cell.components[0].props!.dashboard, { kind: "schema" })).toBe("");
        expect(cell.column + (cell.colSpan || 1) - 1).toBeLessThanOrEqual(first.columns);
      }
    }
  });

  it("places new blocks after existing ones without overlap", () => {
    let section = appendDashboardCell({ columns: 3, gap: 16, cells: [] }, block("metrics"));
    for (const variant of ["chart", "feed", "kanban", "gauge"] as const) section = appendDashboardCell(section, block(variant));
    expect(section.cells.map(({ row, column, colSpan }) => [row, column, colSpan ?? 1])).toEqual([[1, 1, 3], [2, 1, 1], [2, 2, 1], [3, 1, 3], [4, 1, 1]]);
  });
});

describe("DashboardBlockEditor", () => {
  it("saves a connected board with suggested fields and the field's own stages", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const connected = { ...block("kanban"), dataBinding: { kind: "schema" }, props: { dashboard: { variant: "kanban", source: "schema", fields: {}, options: {} } } } as ComponentBlock;
    render(<DashboardBlockEditor containers={containers} page={{ name: "Page", sections: [] }} editingComponent={connected} onClose={vi.fn()} onSave={onSave} />);
    await user.click(screen.getByRole("button", { name: "Save block" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a schema.");
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole("combobox", { name: /Schema/ }));
    await user.click(await screen.findByRole("option", { name: "orders" }));
    expect(screen.getByLabelText(/Stage order/)).toHaveValue("Open, Done");
    await user.click(screen.getByRole("button", { name: "Save block" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      id: "cmp_1", type: "dashboard", dataBinding: { kind: "schema", schemaName: "orders" },
      props: { dashboard: { variant: "kanban", source: "schema", limit: 100, fields: { lane: "status", title: "customer", amount: "total" }, options: { lanes: ["Open", "Done"] } } },
    });
  });

  it("keeps the dialog open with a message when saving fails", async () => {
    const user = userEvent.setup();
    render(<DashboardBlockEditor containers={[]} page={{ name: "Page", sections: [] }} editingComponent={null} onClose={vi.fn()} onSave={vi.fn().mockRejectedValue(new Error("no"))} />);
    await user.click(screen.getByRole("button", { name: "Add block" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved");
    expect(screen.getByRole("button", { name: "Add block" })).toBeEnabled();
  });
});

describe("PageDesigner dashboards", () => {
  it("adds a template as a new section", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PageDesigner sections={[]} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Use a dashboard template" }));
    const dialog = await screen.findByRole("dialog", { name: "Dashboard templates" }, { timeout: 5000 });
    await user.click(within(dialog).getByRole("button", { name: /Sales pipeline/ }));
    await user.click(within(dialog).getByRole("button", { name: "Use this template" }));
    expect(onChange.mock.calls.at(-1)?.[0]).toEqual([expect.objectContaining({ columns: 2, cells: expect.arrayContaining([expect.objectContaining({ colSpan: 2 })]) })]);
  });
});
