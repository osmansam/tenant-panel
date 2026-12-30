// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { CompanySSOAccount } from "./CompanySSOAccount";
import * as api from "../../utils/api/sso";
const state = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock("../../utils/api/auth", () => ({ useTenantLogout: () => ({ tenantLogout: state.logout }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("../../utils/api/sso", async original => ({ ...await original<typeof import("../../utils/api/sso")>(), fetchSSOAccount: vi.fn(), linkCompanySSO: vi.fn(), unlinkCompanySSO: vi.fn(), openSSOProvider: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); });
it("loads on demand and reauthenticates before leaving for the company provider", async () => {
  vi.mocked(api.fetchSSOAccount).mockResolvedValue({ available: true, linked: false });
  vi.mocked(api.linkCompanySSO).mockRejectedValueOnce({ response: { data: { data: { code: "mfa_required" } } } }).mockResolvedValueOnce("https://idp.example.test/authorize");
  const user = userEvent.setup(); const client = new QueryClient(); render(<QueryClientProvider client={client}><CompanySSOAccount userID="user" tenantID="tenant" /></QueryClientProvider>);
  expect(api.fetchSSOAccount).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Manage company identity" }));
  await user.type(await screen.findByLabelText("Current password"), "current-password");
  await user.click(screen.getByRole("button", { name: "Link company identity" }));
  const code = screen.getByLabelText("Authenticator or recovery code (if enabled)");
  await waitFor(() => expect(code).toHaveFocus()); await user.type(code, "123456");
  await user.click(screen.getByRole("button", { name: "Link company identity" }));
  await waitFor(() => expect(api.openSSOProvider).toHaveBeenCalledWith("https://idp.example.test/authorize"));
  expect(screen.getByLabelText("Current password")).toHaveValue(""); expect(code).toHaveValue("");
  expect(JSON.stringify(client.getQueryCache().getAll().map(q => q.state.data))).not.toContain("current-password");
});

it.each([true, false])("signs out after unlink only when the API requires it (%s)", async signInRequired => {
  vi.mocked(api.fetchSSOAccount).mockResolvedValue({ available: true, linked: true });
  vi.mocked(api.unlinkCompanySSO).mockResolvedValue({ linked: false, signInRequired });
  state.logout.mockResolvedValue(undefined);
  const user = userEvent.setup(); const client = new QueryClient(); render(<QueryClientProvider client={client}><CompanySSOAccount userID="user" tenantID="tenant" /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Manage company identity" }));
  await user.type(await screen.findByLabelText("Current password"), "current-password");
  await user.type(screen.getByLabelText("Authenticator or recovery code (if enabled)"), "123456");
  await user.click(screen.getByRole("button", { name: "Unlink company identity" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Company identity unlinked");
  expect(state.logout).toHaveBeenCalledTimes(signInRequired ? 1 : 0);
  expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
});
it("preserves the completed unlink and lets the user retry a failed sign-out", async () => {
  vi.mocked(api.fetchSSOAccount).mockResolvedValue({ available: true, linked: true });
  vi.mocked(api.unlinkCompanySSO).mockResolvedValue({ linked: false, signInRequired: true });
  state.logout.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  const user = userEvent.setup(); const client = new QueryClient(); render(<QueryClientProvider client={client}><CompanySSOAccount userID="user" tenantID="tenant" /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Manage company identity" }));
  await user.type(await screen.findByLabelText("Current password"), "current-password");
  await user.click(screen.getByRole("button", { name: "Unlink company identity" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("sign-out could not finish");
  await user.click(screen.getByRole("button", { name: "Sign in with your password" }));
  await waitFor(() => expect(state.logout).toHaveBeenCalledTimes(2));
  expect(api.unlinkCompanySSO).toHaveBeenCalledTimes(1);
});
