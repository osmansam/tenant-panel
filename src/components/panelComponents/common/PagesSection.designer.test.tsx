// @vitest-environment jsdom
import { act, render as renderUI, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const render = (ui: React.ReactNode) => renderUI(ui, { wrapper: MemoryRouter });
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PagesSection } from "./PagesSection";

let mockSubPage: import("../../../utils/api/page").PageModel | undefined;
let mockSections: import("../../../utils/api/page").Section[] | undefined;
let mockLoading = false;
let mockError = false;
const mockRefetch = vi.fn();
const mockSave = vi.fn();
let mockRoles=["project_developer"];
let mockChildren: import("../../../utils/api/page").PageModel[] = [];
const mockDelete = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (value: string) => value }),
}));
vi.mock("react-router-dom", async (importOriginal) => ({ ...await importOriginal<typeof import("react-router-dom")>(), useNavigate: () => vi.fn() }));
vi.mock("../../../context/User.context", () => ({
  useUserContext: () => ({ user: { roles: mockRoles } }),
}));
vi.mock("../../../utils/api/page", () => ({
  useGetTenantPagesQuery: () => ({ isLoading: mockLoading, error: mockError ? new Error("Offline") : null, refetch: mockRefetch, data: mockLoading || mockError ? [] : [{
    id: "page-1",
    name: "Happy Friday",
    slug: "happy-friday",
    icon: "MdCardGiftcard",
    sections: mockSections || [{ columns: 1, gap: 16, cells: [] }],
    filters: [],
    subPage: mockSubPage,
  }, ...mockChildren] }),
  useDeletePage: () => ({ deletePage: vi.fn(), deletePageAsync: mockDelete, isDeleting: false }),
  useUpdatePage: () => ({ updatePage: vi.fn(), updatePageAsync: mockSave, isUpdating: false }),
  useCreatePage: () => ({ createPage: vi.fn(), isCreating: false }),
}));
vi.mock("../../PageDesigner/PageDesigner", () => ({
  PageDesigner: ({ sections, pageSections, onChange, onReorderPageSections }: { sections: import("../../../types/page").GridSection[]; pageSections: import("../../../utils/api/page").Section[]; onChange: (sections: import("../../../types/page").GridSection[]) => void; onReorderPageSections?: (sections: import("../../../utils/api/page").Section[]) => void }) => <div data-testid="designer-content">Canvas workspace<button onClick={() => onChange(sections.slice(1))}>Delete first grid</button><button onClick={() => onReorderPageSections?.([...pageSections].reverse().map((section, order) => ({ ...section, order })))}>Move last section first</button></div>,
}));
vi.mock("../../PageDesigner/PageNavigatorEditor", () => ({
  PageNavigatorEditor: () => <div data-testid="navigation-settings">Breadcrumb settings</div>,
}));
vi.mock("../Modals/CreatePageModal", () => ({ CreatePageModal: () => null }));
vi.mock("../Modals/CreateWithJsonModal", () => ({ CreateWithJsonModal: () => null }));
vi.mock("../Modals/PageDetailsModal", () => ({ PageDetailsModal: () => null }));

describe("PagesSection page deletion", () => {
  beforeEach(() => { mockRoles = ["project_admin"]; mockChildren = []; mockDelete.mockReset().mockResolvedValue({}); });
  afterEach(() => { mockRoles = ["project_developer"]; mockChildren = []; });
  const open = async () => {
    render(<PagesSection />);
    await userEvent.click(screen.getByRole("button", { name: "More options: Happy Friday" }));
  };

  it("asks first, and stays open when deleting fails", async () => {
    mockDelete.mockRejectedValueOnce(new Error("Offline"));
    await open();
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete page" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this page?" });
    expect(mockDelete).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete page" }));
    expect(mockDelete).toHaveBeenCalledWith("page-1");
    expect(screen.getByRole("dialog", { name: "Delete this page?" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete page" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("does not delete a page that has pages under it", async () => {
    mockChildren = [{ id: "child", name: "Rewards", parentPageId: "page-1" }];
    await open();
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete page" }));
    const dialog = screen.getByRole("dialog", { name: "This page cannot be deleted yet" });
    expect(within(dialog).queryByRole("button", { name: "Delete page" })).toBeNull();
  });

  it("is only offered to project admins", async () => {
    mockRoles = ["project_developer"];
    await open();
    expect(screen.queryByRole("menuitem", { name: "Delete page" })).toBeNull();
  });
});

describe("PagesSection designer workspace", () => {
  it("sends nested request edits through Save Page", async () => {
    mockSubPage = { name: "Nested", sections: [], requests: [{ id: "nested", name: "Nested request", source: { transport: "list", schemaName: "products" }, result: { kind: "records" } }] };
    render(<PagesSection />);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("tab", { name: "Page Requests" }));
    await userEvent.clear(screen.getByLabelText("Request name"));
    await userEvent.type(screen.getByLabelText("Request name"), "Changed nested request");
    await userEvent.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledOnce());
    expect(mockSave.mock.calls[0][0].payload.subPage.requests[0].name).toBe("Changed nested request");
  });

  beforeEach(() => { mockSubPage = undefined; mockSections = undefined; mockLoading = false; mockError = false; mockRefetch.mockClear(); mockSave.mockReset().mockResolvedValue({}); });
  it("marks section reordering dirty and saves the full reordered page through Save Page", async () => {
    mockSections = [{ id: "grid", columns: 1, gap: 16, cells: [], order: 0 }, { id: "visual", type: "component", order: 1, component: { id: "hero", type: "custom", props: { visualBuilder: { document: { name: "Preserve" } } } } }];
    render(<PagesSection />);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Move last section first" }));
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    expect(mockSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledOnce());
    const payload = mockSave.mock.calls[0][0].payload;
    expect(payload.sections).toEqual([{ ...mockSections[1], order: 0 }, { ...mockSections[0], order: 1 }]);
    expect(payload.name).toBe("Happy Friday");
  });

  it("keeps a surviving grid after an intervening visual section when an earlier grid is deleted", async () => {
    mockSections = [
      { id: "grid-a", type: "grid", grid: { columns: 1, cells: [] } },
      { id: "visual-section", type: "component", component: { id: "visual", type: "custom", props: { visualBuilder: { document: { name: "Keep me" } } } } },
      { id: "grid-b", type: "grid", grid: { columns: 2, cells: [] } },
    ];
    render(<PagesSection />);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete first grid" }));
    await userEvent.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][0].payload.sections).toEqual([
      { ...mockSections[1], order: 0 }, { ...mockSections[2], order: 1 },
    ]);
  });

  it("separates content, navigation, and page settings into accessible tabs", async () => {
    const user = userEvent.setup();
    const { container } = render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));

    const workspace = screen.getByTestId("page-editor-workspace");
    expect(workspace).toHaveClass("bg-ui-page");
    expect(container).not.toContainElement(workspace);
    expect(document.body).toContainElement(workspace);

    const tabs = screen.getByRole("tablist", { name: "Page editor sections" });
    const toolbar = screen.getByTestId("page-editor-toolbar");
    expect(toolbar).toContainElement(tabs);
    expect(within(toolbar).getByRole("heading", { name: "Happy Friday" })).toBeInTheDocument();
    expect(within(toolbar).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(toolbar).getByRole("button", { name: "Save Page" })).toBeInTheDocument();
    expect(tabs).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Content" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("designer-content")).toBeInTheDocument();
    expect(screen.queryByTestId("navigation-settings")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Navigation" }));
    expect(screen.getByTestId("navigation-settings")).toBeInTheDocument();
    expect(screen.queryByTestId("designer-content")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Page settings" }));
    expect(screen.getByLabelText("Page Name")).toHaveValue("Happy Friday");
    expect(screen.getByLabelText("Page Icon")).toBeInTheDocument();
  });

  it("shows page loading and retry states instead of an empty project", async () => {
    mockLoading = true;
    const { rerender } = render(<PagesSection />);
    expect(screen.getByRole("status", { name: "Loading pages" })).toBeInTheDocument();
    mockLoading = false;
    mockError = true;
    rerender(<PagesSection />);
    expect(screen.getByRole("alert")).toHaveTextContent("Pages could not be loaded");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mockRefetch).toHaveBeenCalledOnce();
  });


  it("keeps edited page details until changes are saved or explicitly discarded", async () => {
    const user = userEvent.setup();
    render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("tab", { name: "Page settings" }));
    await user.clear(screen.getByLabelText("Page Name"));
    await user.type(screen.getByLabelText("Page Name"), "Customer Portal");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText("Page Name")).toHaveValue("Customer Portal");
    await user.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(screen.getByText("All changes saved")).toBeInTheDocument());
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ name: "Customer Portal" }) }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("page-editor-workspace")).not.toBeInTheDocument();
  });

  it("retains changes after a save failure and supports keyboard tab navigation", async () => {
    mockSave.mockRejectedValueOnce(new Error("Offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const content = screen.getByRole("tab", { name: "Content" });
    content.focus();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Page settings" })).toHaveAttribute("aria-selected", "true");
    await user.type(screen.getByLabelText("Page Name"), " updated");
    await user.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Your page could not be saved"));
    expect(screen.getByLabelText("Page Name")).toHaveValue("Happy Friday updated");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    vi.restoreAllMocks();
  });


  it("preserves edits made while an earlier save is in flight", async () => {
    let finishSave: (value: unknown) => void = () => {};
    mockSave.mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));
    const user = userEvent.setup();
    render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("tab", { name: "Page settings" }));
    const name = screen.getByLabelText("Page Name");
    await user.clear(name);
    await user.type(name, "First draft");
    await user.click(screen.getByRole("button", { name: "Save Page" }));
    await user.clear(name);
    await user.type(name, "Newer draft");
    await act(async () => { finishSave({}); });
    expect(name).toHaveValue("Newer draft");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("warns before leaving a dirty editor and removes the warning after discard", async () => {
    const user = userEvent.setup();
    render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("tab", { name: "Page settings" }));
    await user.type(screen.getByLabelText("Page Name"), " changed");
    const dirtyUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyUnload);
    expect(dirtyUnload.defaultPrevented).toBe(true);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByTestId("page-editor-workspace")).not.toBeInTheDocument();
    const cleanUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanUnload);
    expect(cleanUnload.defaultPrevented).toBe(false);
  });


  it("finds pages by name or URL and distinguishes no results from an empty project", async () => {
    const user = userEvent.setup();
    render(<PagesSection />);
    const search = screen.getByRole("searchbox", { name: "Search pages" });
    await user.type(search, "happy-friday");
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "missing-page");
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "No pages match your search" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("edits, saves, and resets page appearance in Page settings", async () => {
    const user = userEvent.setup();
    render(<PagesSection />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("tab", { name: "Page settings" }));
    await user.click(screen.getByRole("button", { name: /Executive/i }));
    await user.click(screen.getByRole("button", { name: /^System$/i }));
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].payload.theme).toEqual({
      preset: "executive",
      mode: "system",
    });

    await user.click(screen.getByRole("button", { name: /Reset appearance/i }));
    await user.click(screen.getByRole("button", { name: "Save Page" }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect(mockSave.mock.calls[1][0].payload.theme).toBeNull();
  });

});

it("closes a mounted page editor after demotion and removes save actions",async()=>{mockRoles=["project_editor"];const {rerender}=render(<PagesSection/>);await userEvent.click(screen.getByRole("button",{name:"Edit"}));expect(screen.getByRole("button",{name:"Save Page"})).toBeInTheDocument();mockRoles=["project_viewer"];rerender(<PagesSection/>);expect(screen.queryByRole("button",{name:"Save Page"})).not.toBeInTheDocument();expect(screen.queryByTestId("designer-content")).not.toBeInTheDocument();mockRoles=["project_developer"]});
