// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import TenantSSOPage from "./TenantSSOPage";
import * as api from "../utils/api/sso";
const state = vi.hoisted(() => ({ scope: "tenant", roles: ["tenant_owner"] }));
vi.mock("../context/User.context", () => ({ useUserContext: () => ({ user: { id: "owner", tenantId: "company", roleScope: state.scope, roles: state.roles } }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("../utils/api/sso", async original => ({ ...await original<typeof import("../utils/api/sso")>(), fetchSSOConfig: vi.fn(), saveSSOConfig: vi.fn(), removeSSOConfig: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); state.scope = "tenant"; state.roles = ["tenant_owner"]; });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><TenantSSOPage /></QueryClientProvider>); return client; }
it.each(["project", "member"])("does not fetch configuration from an ineligible %s workspace", scope => {
  if (scope === "member") state.roles = ["tenant_member"]; else state.scope = scope;
  mount(); expect(screen.getByRole("alert")).toHaveTextContent("owner or administrator"); expect(api.fetchSSOConfig).not.toHaveBeenCalled();
});
it("explains pending server setup without offering unusable configuration controls", async () => {
  vi.mocked(api.fetchSSOConfig).mockResolvedValue({ available: false, connection: null, callbackUrl: "" }); mount();
  expect(await screen.findByText(/Company sign-in is awaiting server setup/)).toBeInTheDocument();
  expect(screen.queryByLabelText("Client secret")).not.toBeInTheDocument();
});
it("keeps the client secret out of query data and clears it after saving", async () => {
  const config = { available: true, connection: null, callbackUrl: "https://api.example.test/api/v1/tenant/auth/sso/callback" };
  vi.mocked(api.fetchSSOConfig).mockResolvedValue(config);
  vi.mocked(api.saveSSOConfig).mockResolvedValue({ id: "connection", issuer: "https://idp.example.test", clientId: "client", enabled: false, version: 1 });
  const user = userEvent.setup(); const client = mount();
  await user.type(await screen.findByLabelText("Issuer URL"), "https://idp.example.test");
  await user.type(screen.getByLabelText("Client ID"), "client");
  await user.type(screen.getByLabelText("Client secret"), "SENSITIVE-CLIENT-SECRET");
  await user.click(screen.getByRole("button", { name: "Save company connection" }));
  await waitFor(() => expect(screen.getByLabelText("Client secret")).toHaveValue(""));
  expect(api.saveSSOConfig).toHaveBeenCalledWith(expect.objectContaining({ clientSecret: "SENSITIVE-CLIENT-SECRET", version: 0 }));
  expect(JSON.stringify(client.getQueryCache().getAll().map(q => q.state.data))).not.toContain("SENSITIVE");
  expect(client.getMutationCache().getAll()).toHaveLength(0);
});
