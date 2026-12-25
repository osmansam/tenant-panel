// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GeneralContextProvider } from "../context/General.context";
import { WorkspaceTopBar } from "./WorkspaceTopBar";

const mockNavigate = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (value: string) => value }),
}));
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mockNavigate,
}));
vi.mock("../context/User.context", () => ({
  useUserContext: () => ({ user: { roles: ["project_admin"] } }),
}));
vi.mock("../hooks/useTenant", () => ({
  default: () => ({ currentTenant: { name: "Acme Corp", slug: "acme" } }),
}));
vi.mock("../hooks/useCurrentProject", () => ({
  useCurrentProject: () => ({
    isInProject: true,
    currentProject: { name: "Urbana", slug: "urbana", isActive: true },
  }),
}));
vi.mock("../utils/api/auth", () => ({
  useSwitchBackToTenant: () => ({ switchBackToTenant: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  mockNavigate.mockReset();
});

describe("WorkspaceTopBar and CommandPalette", () => {
  it("renders tenant/project/section breadcrumbs and navigates via Cmd+K command palette", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/pages"]}>
        <GeneralContextProvider>
          <WorkspaceTopBar />
        </GeneralContextProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByText("Urbana")).toBeInTheDocument();
    expect(screen.getByText("Pages")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const search = screen.getByRole("combobox", { name: "Search commands" });
    await user.type(search, "Collections");
    fireEvent.keyDown(search, { key: "Enter" });

    expect(mockNavigate).toHaveBeenCalledWith("/collections");
    expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();
  });
});

it("contains keyboard focus and restores the palette opener when dismissed from a result", async () => {
 render(<MemoryRouter><GeneralContextProvider><WorkspaceTopBar /></GeneralContextProvider></MemoryRouter>);
 const trigger=screen.getByRole("button",{name:/Open command palette/});
 await userEvent.click(trigger);const search=screen.getByRole("combobox",{name:"Search commands"});await userEvent.click(search);
 await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
 expect(screen.getByRole("dialog",{name:"Command palette"})).toContainElement(document.activeElement as HTMLElement);
 await userEvent.keyboard("{Escape}");
 await waitFor(()=>expect(trigger).toHaveFocus());
});
