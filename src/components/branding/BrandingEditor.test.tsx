// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrandingEditor } from "./BrandingEditor";

const state = vi.hoisted(() => ({
  error: false,
  loading: false,
  pending: false,
  patch: vi.fn(),
  upload: vi.fn(),
  reset: vi.fn(),
  refetch: vi.fn(),
  data: undefined as undefined | typeof branding,
}));

const branding = {
  overrides: { displayName: "A very long project branding name that must remain readable", primaryColor: "#7C3AED" },
  effective: {
    displayName: "Tenant Brand", logoAlt: "Tenant logo", primaryColor: "#7C3AED",
    loginBrandingEnabled: true, logoUrl: "/logo.png", compactLogoUrl: "/compact.png", faviconUrl: "/favicon.png",
  },
};

vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("../../utils/api/branding", () => ({
  useTenantBranding: () => ({ data: state.data || branding, isError: state.error, isLoading: state.loading, refetch: state.refetch }),
  useProjectBranding: () => ({ data: state.data || branding, isError: state.error, isLoading: state.loading, refetch: state.refetch }),
  usePatchBranding: () => ({ mutateAsync: state.patch, isPending: state.pending }),
  useUploadBrandingAsset: () => ({ mutateAsync: state.upload, isPending: false }),
  useResetBrandingAsset: () => ({ mutateAsync: state.reset, isPending: false }),
}));

describe("BrandingEditor", () => {
  beforeEach(() => {
    state.error = false;
    state.loading = false;
    state.pending = false;
    state.data = undefined;
    vi.clearAllMocks();
  });

  it("associates validation errors and keeps long names readable", async () => {
    const user = userEvent.setup();
    render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    const color = screen.getByRole("textbox", { name: "Primary color" });
    await user.clear(color);
    await user.type(color, "not-a-color");
    await user.click(screen.getByRole("button", { name: "Save branding" }));
    expect(color).toHaveAttribute("aria-invalid", "true");
    expect(color).toHaveAccessibleDescription(/six-digit hex color/i);
    expect(screen.getByDisplayValue(/A very long project branding/)).toHaveClass("min-w-0");
  });

  it("supports inheritance and warns while changes are dirty", async () => {
    const user = userEvent.setup();
    render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    await user.click(screen.getAllByRole("button", { name: "Use tenant default" })[0]);
    const event = new Event("beforeunload", { cancelable: true });
    fireEvent(window, event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("disables duplicate saves while pending and exposes load failures", () => {
    state.pending = true;
    const { rerender } = render(<BrandingEditor scope="tenant" tenantId="tenant-1" />);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    state.error = true;
    rerender(<BrandingEditor scope="tenant" tenantId="tenant-1" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Branding settings could not be loaded");
  });

  it("separates asset uploads from identity edits and discards unsaved identity changes", async () => {
    const user = userEvent.setup();
    render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    const name = screen.getByRole("textbox", { name: "Display name" });
    await user.clear(name);
    await user.type(name, "New identity");
    expect(screen.getByRole("status", { name: "Branding save status" })).toHaveTextContent("Unsaved identity changes");
    await user.click(screen.getByRole("tab", { name: "Brand assets" }));
    expect(screen.getAllByRole("button", { name: "Upload" })).toHaveLength(3);
    expect(screen.queryByRole("textbox", { name: "Display name" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await user.click(screen.getByRole("tab", { name: "Identity" }));
    expect(screen.getByRole("textbox", { name: "Display name" })).toHaveValue(branding.overrides.displayName);
    expect(state.patch).not.toHaveBeenCalled();
  });

  it("preserves entered identity after save failure and supports retry", async () => {
    const user = userEvent.setup();
    state.patch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(branding);
    render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    const name = screen.getByRole("textbox", { name: "Display name" });
    await user.clear(name);
    await user.type(name, "New identity");
    await user.click(screen.getByRole("button", { name: "Save branding" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Branding could not be saved");
    expect(name).toHaveValue("New identity");
    await user.click(screen.getByRole("button", { name: "Save branding" }));
    expect(state.patch).toHaveBeenLastCalledWith({ displayName: "New identity" });
    expect(screen.getByRole("status", { name: "Branding save status" })).toHaveTextContent("Identity changes saved");
  });

  it("retries a failed branding read", async () => {
    const user = userEvent.setup();
    state.error = true;
    render(<BrandingEditor scope="tenant" tenantId="tenant-1" />);
    await user.click(screen.getByRole("button", { name: "Retry loading branding" }));
    expect(state.refetch).toHaveBeenCalled();
  });

  it("preserves identity edits when an uploaded asset refreshes branding", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    const name = screen.getByRole("textbox", { name: "Display name" });
    await user.clear(name);
    await user.type(name, "My unsaved identity");
    state.data = { ...branding, effective: { ...branding.effective, logoUrl: "/new-logo.png" } };
    rerender(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    expect(name).toHaveValue("My unsaved identity");
    expect(screen.getByRole("status", { name: "Branding save status" })).toHaveTextContent("Unsaved identity changes");
    expect(screen.getByRole("complementary", { name: "Live branding preview" }).querySelector("img")).toHaveAttribute("src", "/favicon.png");
  });

  it("allows invalid local overrides to be reset without sending their values", async () => {
    const user = userEvent.setup();
    state.patch.mockResolvedValue(branding);
    render(<BrandingEditor scope="project" tenantId="tenant-1" projectId="project-1" />);
    const color = screen.getByRole("textbox", { name: "Primary color" });
    await user.clear(color);
    await user.type(color, "invalid");
    const colorReset = color.closest("div.block")?.querySelector("button");
    expect(colorReset).toBeTruthy();
    await user.click(colorReset!);
    expect(color).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save branding" }));
    expect(state.patch).toHaveBeenCalledWith({ reset: ["primaryColor"] });
  });

  it("renders branding as read-only without mutation controls", () => {
    render(
      <BrandingEditor
        scope="project"
        tenantId="tenant-1"
        projectId="project-1"
        readOnly
      />,
    );
    expect(screen.getByRole("textbox", { name: "Display name" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Brand the login page" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save branding" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload" })).not.toBeInTheDocument();
  });
});

it('retires unsaved identity fields when the selected project changes', async()=>{
 const mounted=render(<BrandingEditor scope="project" tenantId="tenant" projectId="first" />);
 await userEvent.clear(screen.getByLabelText('Display name'));await userEvent.type(screen.getByLabelText('Display name'),'Old project draft');
 state.data={...branding,overrides:{...branding.overrides,displayName:'Second project'},effective:{...branding.effective,displayName:'Second project'}};
 mounted.rerender(<BrandingEditor scope="project" tenantId="tenant" projectId="second" />);
 expect(screen.getByLabelText('Display name')).toHaveValue('Second project');
});
