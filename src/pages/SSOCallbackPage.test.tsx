// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SSOCallbackPage from "./SSOCallbackPage";
import * as api from "../utils/api/sso";
const state = vi.hoisted(() => ({ navigate: vi.fn(), setUser: vi.fn(), search: "" }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("react-router-dom", () => ({ useLocation: () => ({ search: state.search }), useNavigate: () => state.navigate, Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("../context/User.context", () => ({ useUserContext: () => ({ setUser: state.setUser }) }));
vi.mock("../utils/api/sso", async original => ({ ...await original<typeof import("../utils/api/sso")>(), completeCompanySSO: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); state.search = ""; localStorage.clear(); });
function mount() { const client = new QueryClient(); render(<QueryClientProvider client={client}><SSOCallbackPage /></QueryClientProvider>); return client; }
it("does not consume a completion ticket on mount and focuses local MFA when required", async () => {
  vi.mocked(api.completeCompanySSO).mockRejectedValueOnce({ response: { data: { data: { code: "mfa_required" } } } }).mockResolvedValueOnce({ status: 200, message: "ok", data: { linked: false, user: { id: "owner", email: "owner@example.test", name: "Owner" }, tenant: { id: "tenant", name: "Company", slug: "company", ownerUserId: "owner", isActive: true, createdAt: "2026-12-28T00:00:00Z", updatedAt: "2026-12-28T00:00:00Z" }, roles: ["tenant_member"], allTenants: [] } } as api.SSOCompletion);
  const user = userEvent.setup(); mount();
  expect(api.completeCompanySSO).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Finish company sign-in" }));
  const code = await screen.findByLabelText("Authenticator or recovery code");
  await waitFor(() => expect(code).toHaveFocus());
  await user.type(code, " RECOVERY-ONE ");
  await user.click(screen.getByRole("button", { name: "Finish company sign-in" }));
  await waitFor(() => expect(state.navigate).toHaveBeenCalledWith("/projects", { replace: true }));
  expect(state.setUser).toHaveBeenCalledWith(expect.objectContaining({ tenantId: "tenant", roleScope: "tenant" }));
  expect(JSON.stringify(localStorage)).not.toContain("RECOVERY-ONE");
});
it("returns identity linking to account security without replacing local user context", async () => {
  vi.mocked(api.completeCompanySSO).mockResolvedValue({ data: { linked: true } } as api.SSOCompletion);
  const user = userEvent.setup(); mount();
  await user.click(screen.getByRole("button", { name: "Finish company sign-in" }));
  await waitFor(() => expect(state.navigate).toHaveBeenCalledWith("/account/security", { replace: true }));
  expect(state.setUser).not.toHaveBeenCalled();
});
it("explains unlinked identities and never tries to consume a failed callback", () => {
  state.search = "?result=not_linked&code=untrusted-code"; mount();
  expect(screen.getByRole("alert")).toHaveTextContent("link your company identity");
  expect(screen.queryByRole("button", { name: "Finish company sign-in" })).not.toBeInTheDocument();
  expect(api.completeCompanySSO).not.toHaveBeenCalled();
});
