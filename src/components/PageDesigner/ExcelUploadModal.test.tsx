// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalculationReport, ExcelAnalysis, ImportPlan } from "../../utils/api/excelImport";
import { ExcelUploadModal } from "./ExcelUploadModal";

const { analyze, importFiles } = vi.hoisted(() => ({
  analyze: vi.fn(),
  importFiles: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (text: string, values?: Record<string, unknown>) =>
      text.replace(/{{(\w+)}}/g, (_, key: string) => String(values?.[key])),
  }),
}));
vi.mock("../../utils/api/excelImport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/api/excelImport")>()),
  useExcelImport: () => ({ analyze, importFiles }),
}));

const column = (name: string, label: string, type = "string") => ({ name, label, type });
const analysis = (): ExcelAnalysis => ({
  tables: [
    { key: "0", fileName: "Customers.xlsx", schemaName: "customers", displayName: "Customers", rowCount: 3, nameTaken: false, columns: [column("name", "Name"), column("email", "Email")] },
    { key: "1", fileName: "Orders.xlsx", schemaName: "orders", displayName: "Orders", rowCount: 4, nameTaken: false, columns: [column("no", "No"), column("customer", "Customer")] },
  ],
  existing: [{ schemaName: "employees", columns: [column("code", "Code")] }],
  links: [{ source: "1", column: "customer", target: { kind: "file", key: "0" }, matchBy: "name", showAs: "name", multiple: false, onMissing: "", onAmbiguous: "" }],
  reports: [{
    total: 4, matched: 1, missingCount: 2, missingValues: 1, ambiguousCount: 1, unresolved: 3,
    missing: [{ key: "ali yilmz", value: "Ali Yilmz", count: 2, candidates: [{ ref: "row:2", label: "Ali Yılmaz · ali@x.com" }] }],
    ambiguous: [{ key: "row:5|ece", value: "Ece", row: 5, count: 1, context: "A4", candidates: [{ ref: "row:3", label: "Ece · a@x.com" }, { ref: "row:4", label: "Ece · b@x.com" }] }],
  }],
  suggestedCalculations: [],
  calculations: [],
  calculationReports: [],
});
const xlsx = (name: string) => new File(["x"], name);
const pick = (label: string, option: string) => {
  fireEvent.keyDown(screen.getByLabelText(label), { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: option }));
};
const review = async () => {
  render(<ExcelUploadModal isOpen onClose={vi.fn()} />);
  await userEvent.upload(screen.getByLabelText("Excel files"), [xlsx("Customers.xlsx"), xlsx("Orders.xlsx")]);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Review collections and links");
};
const importButton = () => screen.getByRole("button", { name: "Import" });

describe("ExcelUploadModal", () => {
  beforeEach(() => {
    analyze.mockReset().mockImplementation(() => Promise.resolve(analysis()));
    importFiles.mockReset().mockResolvedValue({ collections: [], pages: [] });
  });

  it("reads several files together and rejects old formats", async () => {
    render(<ExcelUploadModal isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Excel files"), {
      target: { files: [xlsx("Customers.xlsx"), xlsx("Orders.xlsx"), xlsx("Old.xls")] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Only .xlsx files");
    expect(screen.queryByText("Old.xls")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Review collections and links");
    expect((analyze.mock.calls[0][0] as File[]).map((file) => file.name)).toEqual(["Customers.xlsx", "Orders.xlsx"]);
    expect(document.body).not.toHaveTextContent(/\bcontainers?\b/i);
  });

  it("imports only after every value has a decision", async () => {
    await review();
    expect(importButton()).toBeDisabled();
    pick("Decision for “Ali Yilmz”", "Ali Yılmaz · ali@x.com");
    expect(importButton()).toBeDisabled();
    pick("Decision for Row 5: “Ece”", "Ece · b@x.com");
    expect(importButton()).toBeEnabled();
    expect(analyze).toHaveBeenCalledTimes(1);

    await userEvent.click(importButton());
    const plan = importFiles.mock.calls[0][1] as ImportPlan;
    expect(plan.tables).toEqual([{ key: "0", schemaName: "customers" }, { key: "1", schemaName: "orders" }]);
    expect(plan.links[0]).toMatchObject({ valueChoices: { "ali yilmz": "row:2" }, rowChoices: { "row:5|ece": "row:4" } });
  });

  it("clears old answers and checks again when the matching changes", async () => {
    await review();
    await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
    expect(importButton()).toBeEnabled();
    pick("Match by", "Email");
    expect(importButton()).toBeDisabled();
    await waitFor(() => expect(analyze).toHaveBeenCalledTimes(2));
    expect((analyze.mock.calls[1][1] as ImportPlan).links[0]).toMatchObject({ matchBy: "email", onMissing: "" });
    expect(await screen.findByText("1 of 4 matched")).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it("does not import with an old result after a failed check", async () => {
    await review();
    await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
    analyze.mockRejectedValueOnce(new Error("offline"));
    pick("Show as", "Email");
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(importButton()).toBeDisabled();
  });

  it("offers existing collections but never new records in them", async () => {
    await review();
    pick("Links to", "employees (existing)");
    await screen.findByText("1 of 4 matched");
    expect(screen.queryByRole("button", { name: "Create all missing" })).toBeNull();
    fireEvent.keyDown(screen.getByLabelText("Decision for “Ali Yilmz”"), { key: "ArrowDown" });
    expect(screen.queryByRole("option", { name: "Create a new record" })).toBeNull();
  });

  it("keeps the diagram and link titles in step with the links", async () => {
    await review();
    const boxes = () => Array.from(document.querySelectorAll("[data-diagram-box]"), (box) => box.getAttribute("data-diagram-box"));
    expect(screen.getByText("Orders.Customer → Customers.Name")).toBeInTheDocument();
    expect(boxes()).toEqual(["Customers", "Orders"]);
    expect(document.querySelectorAll("[data-diagram-edge]")).toHaveLength(1);
    pick("Links to", "employees (existing)");
    expect(boxes()).toEqual(["Customers", "Orders", "employees"]);
    await userEvent.click(screen.getByRole("button", { name: "Remove link" }));
    expect(screen.queryByRole("region", { name: "Relationship diagram" })).toBeNull();
  });

  it("adds and removes links, and blocks an incomplete one", async () => {
    await review();
    await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
    pick("Add a link from", "Orders");
    const cards = screen.getAllByRole("listitem", { name: "Link from Orders" });
    expect(cards).toHaveLength(2);
    expect(importButton()).toBeDisabled();
    await userEvent.click(within(cards[1]).getByRole("button", { name: "Remove link" }));
    await waitFor(() => expect(importButton()).toBeEnabled());
  });

  it("stops name clashes before importing and keeps the screen after a failure", async () => {
    await review();
    await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
    const name = screen.getByLabelText("Orders.xlsx");
    fireEvent.change(name, { target: { value: "Customers" } });
    expect(screen.getAllByText("Two files use this name")).toHaveLength(2);
    fireEvent.change(name, { target: { value: "employees" } });
    expect(screen.getByText("A collection with this name already exists")).toBeInTheDocument();
    fireEvent.change(name, { target: { value: "orders2" } });
    importFiles.mockRejectedValueOnce({ response: { data: { message: "Nothing was saved." } } });
    await userEvent.click(importButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing was saved.");
    expect(importButton()).toBeEnabled();
  });

  describe("pages", () => {
    const ready = async () => {
      await review();
      await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
    };
    const importedPages = async () => {
      await userEvent.click(importButton());
      return (importFiles.mock.calls[0][1] as ImportPlan).pages;
    };
    const customers = { key: "0", title: "Customers" };
    const orders = { key: "1", title: "Orders" };

    it("suggests a layout and creates the one that is chosen", async () => {
      await ready();
      expect(screen.getByRole("radio", { name: "A page for each file" })).toBeChecked();
      expect(screen.queryByRole("radio", { name: "Related files together" })).toBeNull();
      await userEvent.click(screen.getByRole("radio", { name: "One page with tabs" }));
      fireEvent.change(screen.getByLabelText("Page name"), { target: { value: "" } });
      expect(importButton()).toBeDisabled();
      expect(screen.getByText("Name every page and tab to continue")).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText("Page name"), { target: { value: "Shop" } });
      fireEvent.change(screen.getByLabelText("Tab name for Orders.xlsx"), { target: { value: "Sales" } });
      expect(await importedPages()).toEqual([{ name: "Shop", tables: [customers, { key: "1", title: "Sales" }] }]);
    });

    it("moves files between pages and removes a page without losing the file", async () => {
      await ready();
      pick("Move Orders.xlsx to", "Customers");
      expect(screen.getAllByLabelText("Page name")).toHaveLength(1);
      pick("Move Orders.xlsx to", "New page");
      await userEvent.click(screen.getByRole("button", { name: "Remove page Customers" }));
      expect(screen.getByText("Imported without a page")).toBeInTheDocument();
      pick("Add Customers.xlsx to", "Orders");
      await userEvent.click(screen.getByRole("button", { name: "Remove page Orders" }));
      pick("Add Orders.xlsx to", "New page");
      expect(await importedPages()).toEqual([{ name: "Orders", tables: [orders] }]);
      expect((importFiles.mock.calls[0][1] as ImportPlan).tables).toHaveLength(2);
    });

    it("can import without pages", async () => {
      await ready();
      await userEvent.click(screen.getByRole("radio", { name: "No pages" }));
      expect(screen.queryByLabelText("Page name")).toBeNull();
      expect(await importedPages()).toEqual([]);
    });
  });

  describe("calculations", () => {
    const report = (changes: Partial<CalculationReport> = {}): CalculationReport => ({
      total: 4, calculated: 4, differenceCount: 0, blockedCount: 0, uncomparedCount: 0, differences: [], blocked: [], ...changes,
    });
    const withFormula = (changes: Partial<CalculationReport> = {}, linked = false): ExcelAnalysis => {
      const base = analysis();
      const equation = linked ? "quantity * customer.rate" : "quantity * price";
      const calculation = { source: "1", column: "total", equation };
      base.tables[0].columns.push(column("rate", "Rate", "float"));
      base.tables[1].columns.push(column("quantity", "Quantity", "int"), column("price", "Price", "float"), column("total", "Total", "int"));
      return {
        ...base,
        ...(linked ? {} : { links: [], reports: [] }),
        suggestedCalculations: [{ ...calculation, formula: "=B2*C2", textResult: false }],
        calculations: [calculation],
        calculationReports: [report(changes)],
      };
    };
    const keep = () => screen.getByRole("checkbox", { name: "Keep Total calculated" });
    const sentPlan = () => analyze.mock.calls[analyze.mock.calls.length - 1][1] as ImportPlan;

    it("keeps a matching formula calculated, or imports plain values", async () => {
      analyze.mockImplementation(() => Promise.resolve(withFormula()));
      await review();
      expect(screen.getByText("Same as Excel")).toBeInTheDocument();
      expect(keep()).toBeChecked();
      expect(screen.getByText("Use + - * / and brackets with: no, customer, quantity, price")).toBeInTheDocument();
      await userEvent.click(importButton());
      expect((importFiles.mock.calls[0][1] as ImportPlan).calculations).toEqual([{ source: "1", column: "total", equation: "quantity * price" }]);
    });

    it("leaves a formula off when its results differ, and explains the rows", async () => {
      const differs = withFormula({
        calculated: 3, differenceCount: 1, differences: [{ row: 3, excel: "99", calculated: 40 }],
        blockedCount: 1, blocked: [{ row: 5, reason: "empty", column: "Quantity" }],
      });
      analyze.mockImplementation(() => Promise.resolve(differs));
      await review();
      expect(keep()).not.toBeChecked();
      expect(screen.getByText("Row 3: Excel has 99, the calculation gives 40")).toBeInTheDocument();
      expect(screen.getByText("Row 5: Quantity is empty")).toBeInTheDocument();
      expect(importButton()).toBeEnabled();
      await userEvent.click(keep());
      expect(importButton()).toBeDisabled();
      expect(await screen.findByText("Rows to check: 2")).toBeInTheDocument();
      expect(sentPlan().calculations).toHaveLength(1);
      await userEvent.click(keep());
      await waitFor(() => expect(importButton()).toBeEnabled());
      await userEvent.click(importButton());
      expect((importFiles.mock.calls[0][1] as ImportPlan).calculations).toEqual([]);
    });

    it("does not import a calculation that is empty or wrong", async () => {
      analyze.mockImplementation(() => Promise.resolve(withFormula()));
      await review();
      const input = screen.getByLabelText("Calculation");
      fireEvent.change(input, { target: { value: "" } });
      expect(importButton()).toBeDisabled();
      expect(screen.getByText("Finish the calculation or import plain values")).toBeInTheDocument();
      analyze.mockImplementation(() => Promise.resolve(withFormula({ error: "\"cost\" is missing" })));
      fireEvent.change(input, { target: { value: "cost * 2" } });
      expect(await screen.findByText('"cost" is missing')).toBeInTheDocument();
      expect(sentPlan().calculations[0].equation).toBe("cost * 2");
      expect(importButton()).toBeDisabled();
    });

    it("checks again after a decision when a calculation uses the linked record", async () => {
      analyze.mockImplementation(() => Promise.resolve(withFormula({}, true)));
      await review();
      expect(screen.getByText("Use + - * / and brackets with: no, quantity, price, customer.name, customer.email, customer.rate")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Leave the rest empty" }));
      await waitFor(() => expect(analyze).toHaveBeenCalledTimes(2));
      expect(sentPlan().links[0]).toMatchObject({ onMissing: "empty", onAmbiguous: "empty" });
      await waitFor(() => expect(importButton()).toBeEnabled());
    });

    it("does not trust other calculations after a failed check", async () => {
      const base = withFormula();
      const extra = { source: "1", column: "no", equation: "total + 1" };
      analyze.mockImplementation(() => Promise.resolve({
        ...base,
        suggestedCalculations: [...base.suggestedCalculations, { ...extra, formula: "=D2+1", textResult: false }],
        calculations: [...base.calculations, extra],
        calculationReports: [report(), report()],
      }));
      await review();
      expect(importButton()).toBeEnabled();
      analyze.mockRejectedValueOnce(new Error("offline"));
      await userEvent.click(keep());
      expect(await screen.findByRole("alert")).toHaveTextContent("offline");
      // "No" still uses Total, which is no longer calculated.
      expect(importButton()).toBeDisabled();
    });

    it("says when there is no Excel result to compare with", async () => {
      analyze.mockImplementation(() => Promise.resolve(withFormula({ uncomparedCount: 4 })));
      await review();
      expect(screen.queryByText("Same as Excel")).toBeNull();
      expect(screen.getByText("Not compared with Excel: 4")).toBeInTheDocument();
    });

    it("explains formulas that cannot be translated", async () => {
      const base = withFormula();
      analyze.mockImplementation(() => Promise.resolve({
        ...base, calculations: [], calculationReports: [],
        suggestedCalculations: [
          { source: "1", column: "total", equation: "", formula: "=SUM(B2:C2)", textResult: false, note: { code: "function", detail: "SUM" } },
          { source: "1", column: "no", equation: "", formula: "=B2&C2", textResult: true, note: { code: "textResult" } },
        ],
      }));
      await review();
      expect(screen.getByText("This formula uses SUM, which calculations do not support.")).toBeInTheDocument();
      expect(screen.getByText(/gives text/)).toBeInTheDocument();
      expect(screen.getAllByRole("checkbox", { name: /calculated/ })).toHaveLength(1);
      expect(importButton()).toBeEnabled();
    });
  });
});
