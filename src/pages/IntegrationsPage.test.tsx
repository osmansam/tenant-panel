// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import IntegrationsPage from "./IntegrationsPage";

const state = vi.hoisted(() => ({
  inProject: true,
  roles: ["project_developer"] as string[],
  roleScope: "project" as "project" | "tenant",
  credentials: [] as Array<Record<string, any>>,
  externalCredentials: [] as Array<Record<string, any>>,
  loading: false,
  externalLoading: false,
  inboundError: null as Error | null,
  outboundError: null as Error | null,
  createPending: false,
  createExternalPending: false,
  create: vi.fn(),
  createExternal: vi.fn(),
  revoke: vi.fn(),
  revokeExternal: vi.fn(),
  refetch: vi.fn(),
  refetchExternal: vi.fn(),
}));

vi.mock("react-router-dom", () => ({ Navigate: ({ to }: { to: string }) => <div>Redirect to {to}</div> }));
vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../hooks/useCurrentProject", () => ({
  useCurrentProject: () => ({
    isInProject: state.inProject,
    currentProject: state.inProject ? { name: "Retail Platform" } : null,
  }),
}));
vi.mock("../context/User.context", () => ({
  useUserContext: () => ({ user: { roles: state.roles, roleScope: state.roleScope } }),
}));
vi.mock("./ExternalAPIsPage", () => ({ default: () => <h1>Tenant shared integrations</h1> }));
vi.mock("../utils/api/container", () => ({
  useContainers: () => [{ schemaName: "orders", workflows: [{ name: "sync" }], dynamicApis: [], pipelines: [] }],
}));
vi.mock("../utils/api/integration", async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    useIntegrationCredentials: () => ({ data: state.credentials, isLoading: state.loading, error: state.inboundError, refetch: state.refetch }),
    useExternalAPICredentials: () => ({ data: state.externalCredentials, isLoading: state.externalLoading, error: state.outboundError, refetch: state.refetchExternal }),
    useCreateIntegrationCredential: () => ({ mutateAsync: state.create, isPending: state.createPending }),
    useRevokeIntegrationCredential: () => ({ mutate: state.revoke }),
    useCreateExternalAPICredential: () => ({ mutateAsync: state.createExternal, isPending: state.createExternalPending }),
    useRevokeExternalAPICredential: () => ({ mutate: state.revokeExternal }),
  };
});

describe("IntegrationsPage", () => {
  beforeEach(() => {
    state.inProject = true;
    state.roles = ["project_developer"];
    state.roleScope = "project";
    state.credentials = [];
    state.externalCredentials = [];
    state.loading = false;
    state.externalLoading = false;
    state.inboundError = null;
    state.outboundError = null;
    state.createPending = false;
    state.createExternalPending = false;
    vi.clearAllMocks();
  });

  it("shows one compact page heading and semantic empty states", () => {
    render(<IntegrationsPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Integrations", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "No external API credentials yet" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "No integration credentials yet" })).toBeInTheDocument();
  });

  it("keeps failed reads visible during search and retries the correct credential query", async () => {
    state.inboundError = new Error("Inbound unavailable");
    state.outboundError = new Error("Outbound unavailable");
    const user = userEvent.setup();
    render(<IntegrationsPage />);
    await user.type(screen.getByRole("searchbox", { name: "Search credentials" }), "warehouse");
    expect(screen.queryByRole("status", { name: "No matching credentials" })).not.toBeInTheDocument();
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(state.refetchExternal).toHaveBeenCalledOnce();
    expect(state.refetch).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Try again" })[1]);
    expect(state.refetch).toHaveBeenCalledOnce();
  });

  it("opens an accessible external credential dialog and toggles secret visibility", async () => {
    const user = userEvent.setup();
    render(<IntegrationsPage />);
    await user.click(screen.getByRole("button", { name: "New external API credential" }));
    expect(screen.getByRole("dialog", { name: "Create external API credential" })).toBeInTheDocument();
    const secret = screen.getByLabelText("External API token");
    expect(secret).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show external API token" }));
    expect(secret).toHaveAttribute("type", "text");
  });

  it("disables create actions while saving to prevent duplicate submissions", async () => {
    const user = userEvent.setup();
    state.createPending = true;
    render(<IntegrationsPage />);
    await user.click(screen.getByRole("button", { name: "New credential" }));
    expect(screen.getByRole("button", { name: "Create credential" })).toBeDisabled();
  });

  it("renders long generated identifiers without changing their value", () => {
    const id = "credential_" + "x".repeat(100);
    state.externalCredentials = [{
      id,
      name: "Staging service",
      authType: "bearer",
      allowedDomains: ["api.example.com"],
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null,
    }];
    render(<IntegrationsPage />);
    expect(screen.getByText(id)).toHaveClass("break-all");
    expect(screen.getByText("Active")).toHaveAttribute("data-variant", "success");
  });

  it("returns to projects when project context is unavailable", () => {
    state.inProject = false;
    render(<IntegrationsPage />);
    expect(screen.getByText("Redirect to /projects")).toBeInTheDocument();
  });

  it("opens shared integrations for a tenant workspace instead of returning to projects", () => {
    state.inProject = false;
    state.roleScope = "tenant";
    state.roles = ["tenant_admin"];
    render(<IntegrationsPage />);
    expect(screen.getByRole("heading", { name: "Tenant shared integrations" })).toBeInTheDocument();
    expect(screen.queryByText("Redirect to /projects")).not.toBeInTheDocument();
  });

  it("rejects project members without integration permission", () => {
    state.roles = ["project_editor"];
    render(<IntegrationsPage />);
    expect(screen.getByText("Redirect to /projects")).toBeInTheDocument();
  });

  it("opens confirmation dialog before revoking a credential", async () => {
    const user = userEvent.setup();
    state.externalCredentials = [{
      id: "cred_123",
      name: "Staging service",
      authType: "bearer",
      allowedDomains: ["api.example.com"],
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null,
    }];
    render(<IntegrationsPage />);
    const revokeButton = screen.getByRole("button", { name: "Revoke Staging service" });
    await user.click(revokeButton);
    expect(screen.getByRole("dialog", { name: "Revoke external API credential" })).toBeInTheDocument();
    expect(screen.getByText(/Are you sure you want to revoke "Staging service"?/)).toBeInTheDocument();

    const confirmButton = screen.getByRole("button", { name: "Revoke credential" });
    await user.click(confirmButton);
    expect(state.revokeExternal).toHaveBeenCalledWith("cred_123");
  });

it("identifies shared keys and prevents project controls from globally revoking them", () => {
  state.externalCredentials = [{ id: "shared", name: "Shared vendor", scope: "tenant", authType: "bearer", allowedDomains: ["api.vendor.com"] }];
  render(<IntegrationsPage />);
  expect(screen.getByText("Tenant shared")).toBeInTheDocument();
  expect(screen.queryByLabelText("Revoke Shared vendor")).not.toBeInTheDocument();
});

});


describe("credential workspace navigation", () => {
  beforeEach(() => {
    state.inProject = true;
    state.roles = ["project_developer"];
    state.roleScope = "project";
    state.loading = false;
    state.externalLoading = false;
    state.createPending = false;
    state.createExternalPending = false;
    state.credentials = [{ id: "incoming", name: "Order sync", expiresAt: "2099-01-01T00:00:00Z", permissions: [{ kind: "workflow", schemaName: "orders", name: "sync", method: "POST" }] }];
    state.externalCredentials = [
      { id: "vendor-active", name: "Warehouse service", authType: "bearer", allowedDomains: ["api.warehouse.com"], expiresAt: null, revokedAt: null },
      { id: "vendor-revoked", name: "Retired service", authType: "header", headerName: "X-Key", allowedDomains: ["legacy.example.com"], revokedAt: "2026-01-01T00:00:00Z" },
    ];
    vi.clearAllMocks();
  });

  it("switches between inbound and outbound credentials without mixing their actions", async () => {
    const user = userEvent.setup();
    render(<IntegrationsPage />);
    await user.click(screen.getByRole("tab", { name: /Inbound access/ }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Order sync");
    expect(screen.queryByText("Warehouse service")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Outbound services/ }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Warehouse service");
    expect(screen.queryByText("Order sync")).not.toBeInTheDocument();
  });

  it("searches real domains and IDs, combines status filtering, and clears an empty result", async () => {
    const user = userEvent.setup();
    render(<IntegrationsPage />);
    const search = screen.getByRole("searchbox", { name: "Search credentials" });
    await user.type(search, "  WAREHOUSE.COM  ");
    expect(screen.getByText("Warehouse service")).toBeInTheDocument();
    expect(screen.queryByText("Retired service")).not.toBeInTheDocument();
    expect(screen.queryByText("Order sync")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Credential status"));
    await user.click(screen.getByRole("option", { name: "Revoked" }));
    expect(screen.getByRole("status", { name: "No matching credentials" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(search).toHaveValue("");
    expect(screen.getByText("Order sync")).toBeInTheDocument();
    await user.type(search, "vendor-revoked");
    expect(screen.getByText("Retired service")).toBeInTheDocument();
    expect(screen.queryByText("Warehouse service")).not.toBeInTheDocument();
  });

  it("finds inbound permissions by schema and operation", async () => {
    render(<IntegrationsPage />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search credentials" }), "orders");
    expect(screen.getByText("Order sync")).toBeInTheDocument();
    expect(screen.queryByText("Warehouse service")).not.toBeInTheDocument();
  });
});
