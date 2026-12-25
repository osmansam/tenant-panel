// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ContainerModel } from "../../../utils/api/container";
import { ContainerDataModal } from "./ContainerDataModal";

const mockDataTable = vi.fn((_props: unknown) => (
  <div>Read-only records</div>
));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      Object.entries(values || {}).reduce(
        (text, [name, value]) => text.replace(`{{${name}}}`, value),
        key,
      ),
  }),
}));

vi.mock("../Tables/DataTable", () => ({
  default: (props: unknown) => mockDataTable(props),
}));

const stock = {
  id: "stock-id",
  schemaName: "stock",
  collectionName: "tenant_stock",
  fields: [],
  routes: {},
  redis: { isRedisCached: false, cacheTime: 0, triggeredRedisCaches: [] },
  pipelines: [],
  dynamicFunctions: [],
  dynamicApis: [],
  populatedRoutes: [],
} satisfies ContainerModel;

describe("ContainerDataModal", () => {
  it("opens a read-only data workspace for the selected container", () => {
    render(
      <ContainerDataModal
        isOpen
        onClose={vi.fn()}
        container={stock}
      />,
    );

    expect(mockDataTable).toHaveBeenCalledWith(
      expect.objectContaining({
        rows: [],
        columns: [],
        rowKeys: [],
        isSearch: true,
      }),
    );
    const dialog = screen.getByRole("dialog", { name: "stock schema preview" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.children.item(1)).toHaveClass("min-w-0");
    expect(screen.getByRole("heading", { name: "stock schema preview" }).firstElementChild).toHaveClass(
      "break-all",
      "sm:break-normal",
    );
    expect(screen.getByText("Sample records generated from stock field definitions. These are not stored project records.")).toHaveClass(
      "break-all",
      "sm:break-normal",
    );
  });
});
