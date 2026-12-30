// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import AccountSecurityPage from "./AccountSecurityPage";
import { refreshManagementContext } from "../utils/managementSession";
import * as api from "../utils/api/mfa";

const state = vi.hoisted(() => ({ logout: vi.fn(), switchBack: vi.fn(), navigate: vi.fn(), roleScope: "tenant", required: false, setUser: vi.fn() }));
vi.mock("../context/User.context", () => ({ useUserContext: () => ({ user: { id: "user-1", tenantId: "tenant-1", roleScope: state.roleScope, mfaEnrollmentRequired: state.required }, setUser: state.setUser }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string, values?: { count?: number }) => s.replace("{{count}}", String(values?.count ?? "")) }) }));
vi.mock("../utils/api/auth", () => ({ useTenantLogout: () => ({ tenantLogout: state.logout }), useSwitchBackToTenant: () => ({ switchBackToTenant: state.switchBack }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => state.navigate }));
vi.mock("../utils/managementSession", () => ({ refreshManagementContext: vi.fn() }));
vi.mock("../utils/api/mfa", async original => ({ ...await original<typeof import("../utils/api/mfa")>(), fetchMFAStatus: vi.fn(), beginMFAEnrollment: vi.fn(), confirmMFAEnrollment: vi.fn(), disableMFA: vi.fn(), regenerateMFARecoveryCodes: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); state.roleScope = "tenant"; state.required = false; });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><AccountSecurityPage /></QueryClientProvider>); return client; }

it("explains missing server configuration and disables enrollment", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: false, enabled: false, recoveryCodesRemaining: 0 });
  mount();
  expect(await screen.findByRole("status", { name: "MFA setup unavailable" })).toHaveTextContent("administrator");
  expect(screen.getByRole("button", { name: "Set up authenticator" })).toBeDisabled();
});

it("keeps enrollment and recovery secrets out of persisted state and the query cache", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: true, enabled: false, recoveryCodesRemaining: 0 });
  vi.mocked(api.beginMFAEnrollment).mockResolvedValue({ id: "enrollment-1", secret: "SENSITIVE-SETUP-KEY", qrCodeDataUrl: "data:image/png;base64,AAAA", otpauthUrl: "otpauth://totp/example", expiresAt: "2030-01-01T00:00:00Z" });
  vi.mocked(api.confirmMFAEnrollment).mockResolvedValue({ recoveryCodes: ["RECOVERY-CODE-1", "RECOVERY-CODE-2"], signInRequired: true });
  const user = userEvent.setup(); const client = mount();
  await screen.findByRole("button", { name: "Set up authenticator" });
  await user.type(screen.getByLabelText("Current password"), "current-password");
  await user.click(screen.getByRole("button", { name: "Set up authenticator" }));
  expect(await screen.findByAltText("Authenticator setup QR code")).toHaveAttribute("src", "data:image/png;base64,AAAA");
  await user.type(screen.getByLabelText("Authenticator code"), "123456");
  await user.click(screen.getByRole("button", { name: "Enable two-factor authentication" }));
  expect(await screen.findByText("RECOVERY-CODE-1")).toBeInTheDocument();
  expect(screen.queryByText("SENSITIVE-SETUP-KEY")).not.toBeInTheDocument();
  expect(api.confirmMFAEnrollment).toHaveBeenCalledWith("enrollment-1", "123456");
  expect(JSON.stringify([...client.getQueryCache().getAll()].map(q => q.state.data))).not.toContain("SENSITIVE");
  expect(JSON.stringify(localStorage)).not.toContain("RECOVERY");
  expect(api.fetchMFAStatus).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "I saved my codes — sign in again" }));
  await waitFor(() => expect(state.logout).toHaveBeenCalledTimes(1));
});

it("preserves the active setup and shows an invalid-code error for retry", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: true, enabled: true, recoveryCodesRemaining: 7 });
  vi.mocked(api.disableMFA).mockRejectedValue({ response: { status: 401, data: { data: { code: "mfa_invalid_code" } } } });
  const user = userEvent.setup(); mount(); await screen.findByText("7 recovery codes remaining");
  await user.type(screen.getByLabelText("Current password"), "current-password");
  await user.type(screen.getByLabelText("Authenticator or recovery code"), "123456");
  await user.click(screen.getByRole("button", { name: "Disable two-factor authentication" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("invalid or has already been used");
  expect(state.logout).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Sign in again" })).not.toBeInTheDocument();
});

it("prompts for sign-in on an expired session without retrying the MFA mutation", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: true, enabled: true, recoveryCodesRemaining: 7 });
  vi.mocked(api.disableMFA).mockRejectedValue({ response: { status: 401, data: { error: "Management session expired or revoked" } } });
  const user = userEvent.setup(); mount(); await screen.findByText("7 recovery codes remaining");
  await user.type(screen.getByLabelText("Current password"), "current-password");
  await user.type(screen.getByLabelText("Authenticator or recovery code"), "123456");
  await user.click(screen.getByRole("button", { name: "Disable two-factor authentication" }));
  const signIn = await screen.findByRole("button", { name: "Sign in again" });
  expect(screen.getByRole("alert")).toHaveTextContent("session expired");
  expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
  expect(api.disableMFA).toHaveBeenCalledTimes(1);
  expect(state.logout).not.toHaveBeenCalled();
  await user.click(signIn); await waitFor(() => expect(state.logout).toHaveBeenCalledTimes(1));
});

it("only navigates to tenant security after a successful workspace switch", async () => {
  state.roleScope = "project"; state.switchBack.mockResolvedValue(false);
  const user = userEvent.setup(); mount();
  await user.click(screen.getByRole("button", { name: "Open tenant account security" }));
  await waitFor(() => expect(state.switchBack).toHaveBeenCalledTimes(1));
  expect(state.navigate).not.toHaveBeenCalled();
  state.switchBack.mockResolvedValue(true);
  await user.click(screen.getByRole("button", { name: "Open tenant account security" }));
  await waitFor(() => expect(state.navigate).toHaveBeenCalledWith("/account/security"));
});

it("clears enrollment secrets when confirmation loses its session", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: true, enabled: false, recoveryCodesRemaining: 0 });
  vi.mocked(api.beginMFAEnrollment).mockResolvedValue({ id: "setup", secret: "PRIVATE-SETUP-KEY", qrCodeDataUrl: "data:image/png;base64,AAAA", otpauthUrl: "otpauth://totp/example", expiresAt: "2030-01-01T00:00:00Z" });
  vi.mocked(api.confirmMFAEnrollment).mockRejectedValue({ response: { status: 401 } });
  const user = userEvent.setup(); mount(); await screen.findByRole("button", { name: "Set up authenticator" });
  await user.type(screen.getByLabelText("Current password"), "current-password");
  await user.click(screen.getByRole("button", { name: "Set up authenticator" }));
  await screen.findByAltText("Authenticator setup QR code");
  await user.type(screen.getByLabelText("Authenticator code"), "123456");
  await user.click(screen.getByRole("button", { name: "Enable two-factor authentication" }));
  await screen.findByRole("button", { name: "Sign in again" });
  expect(screen.queryByAltText("Authenticator setup QR code")).not.toBeInTheDocument();
  expect(screen.queryByText("PRIVATE-SETUP-KEY")).not.toBeInTheDocument();
  expect(api.confirmMFAEnrollment).toHaveBeenCalledTimes(1);
});

it("keeps required enrollment recovery codes visible until the user continues, then verifies access",async()=>{
 state.required=true;
 vi.mocked(api.fetchMFAStatus).mockResolvedValue({available:true,enabled:false,recoveryCodesRemaining:0});
 vi.mocked(api.beginMFAEnrollment).mockResolvedValue({id:"enroll",secret:"SETUP-SECRET",qrCodeDataUrl:"data:image/png;base64,AAAA",otpauthUrl:"otpauth://example",expiresAt:"2030-01-01"});
 vi.mocked(api.confirmMFAEnrollment).mockResolvedValue({recoveryCodes:["SAVE-THIS-CODE"],signInRequired:false});
 vi.mocked(refreshManagementContext).mockResolvedValue({user:{id:"user-1",email:"owner@example.test",tenantId:"tenant-1",roleScope:"tenant",mfaEnrollmentRequired:false,roles:["tenant_member"],isActive:true,createdAt:"2026-12-28",updatedAt:"2026-12-28"}});
 const user=userEvent.setup();mount();expect(await screen.findByRole("status",{name:"Workspace MFA required"})).toBeInTheDocument();await screen.findByRole("button",{name:"Set up authenticator"});
 await user.type(screen.getByLabelText("Current password"),"password");await user.click(screen.getByRole("button",{name:"Set up authenticator"}));await screen.findByAltText("Authenticator setup QR code");await user.type(screen.getByLabelText("Authenticator code"),"123456");await user.click(screen.getByRole("button",{name:"Enable two-factor authentication"}));
 expect(await screen.findByText("SAVE-THIS-CODE")).toBeInTheDocument();expect(refreshManagementContext).not.toHaveBeenCalled();
 await user.click(screen.getByRole("button",{name:"I saved my codes — continue"}));await waitFor(()=>expect(state.navigate).toHaveBeenCalledWith("/projects"));expect(refreshManagementContext).toHaveBeenCalledTimes(1);expect(state.setUser).toHaveBeenCalledWith(expect.objectContaining({mfaEnrollmentRequired:false}));
});

it("explains the plan limit and disables enrollment", async () => {
  vi.mocked(api.fetchMFAStatus).mockResolvedValue({ available: true, enabled: false, recoveryCodesRemaining: 0, upgradeRequired: true });
  mount();
  expect(await screen.findByRole("status", { name: "Plan upgrade required" })).toHaveTextContent("Upgrade to Pro");
  expect(screen.getByLabelText("Current password")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Set up authenticator" })).toBeDisabled();
});
