import { axiosClient } from "./axiosClient";
import type { TenantLoginResponse } from "./auth";
import { getMFAErrorCode, isMFASessionExpired, mfaErrorMessage } from "./mfa";

export interface SSOConnection { id: string; issuer: string; clientId: string; enabled: boolean; version: number }
export interface SSOConfiguration { available: boolean; connection: SSOConnection | null; callbackUrl: string }
export interface SSOAccount { available: boolean; linked: boolean }
export interface SSOUnlinkResult { linked: false; signInRequired: boolean }
export interface SSOConfigInput { issuer: string; clientId: string; clientSecret: string; enabled: boolean; version: number }
export interface SSOCompletion extends TenantLoginResponse { data: TenantLoginResponse["data"] & { linked: boolean } }
const base = "/tenant/auth/sso";
export async function fetchSSOConfig(signal?: AbortSignal): Promise<SSOConfiguration> { return (await axiosClient.get(`${base}/config`, { signal })).data.data; }
export async function saveSSOConfig(input: SSOConfigInput): Promise<SSOConnection> { return (await axiosClient.put(`${base}/config`, input)).data.data; }
export async function removeSSOConfig(): Promise<void> { await axiosClient.delete(`${base}/config`); }
export async function fetchSSOAccount(signal?: AbortSignal): Promise<SSOAccount> { return (await axiosClient.get(`${base}/account`, { signal })).data.data; }
export async function startCompanySSO(tenantSlug: string): Promise<string> { return (await axiosClient.post(`${base}/start`, { tenantSlug: tenantSlug.trim() })).data.data.authorizationUrl; }
export async function linkCompanySSO(password: string, code: string): Promise<string> { return (await axiosClient.post(`${base}/link`, { password, code: code.trim() })).data.data.authorizationUrl; }
export async function unlinkCompanySSO(password: string, code: string): Promise<SSOUnlinkResult> { return (await axiosClient.post(`${base}/unlink`, { password, code: code.trim() })).data.data; }
export async function completeCompanySSO(code: string): Promise<SSOCompletion> { return (await axiosClient.post(`${base}/complete`, { code: code.trim() })).data; }
export function ssoErrorMessage(error: unknown): string {
  if (getMFAErrorCode(error)?.startsWith("mfa_") || isMFASessionExpired(error)) return mfaErrorMessage(error);
  switch (getMFAErrorCode(error)) {
    case "sso_invalid_request": return "This company sign-in request expired or security settings changed. Start again.";
    case "sso_not_linked": return "Sign in with your password and link your company identity in Account security first.";
    case "sso_forbidden": return "You do not have access to this company sign-in setting.";
    default: return "Company sign-in is unavailable. Use your password or contact your administrator.";
  }
}
export function openSSOProvider(address: string): void {
  const url = new URL(address);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid company sign-in address");
  window.location.assign(url.href);
}
