import { axiosClient } from "./axiosClient";
import { getMFAErrorCode, isMFASessionExpired, mfaErrorMessage } from "./mfa";
import { PLAN_UPGRADE_MESSAGE, PLAN_UPGRADE_REQUIRED } from "../mfaErrors";
export type TenantMFAMode = "off" | "admins" | "all";
export interface TenantSecurityPolicy { version: number; mfaMode: TenantMFAMode; updatedBy?: string; updatedAt?: string }
export interface WorkspacePlan { key: string; name: string; mfa: boolean; historyDays: number }
export interface TenantSecurityConfiguration { plan: WorkspacePlan; policy: TenantSecurityPolicy; actorMfaEnabled: boolean; enrollmentAvailable: boolean }
export interface TenantSecurityEvent { id: string; actorId: string; action: string; version: number; beforeMode: string; afterMode: string; createdAt: string }
export interface TenantSecurityHistory { items: TenantSecurityEvent[]; nextCursor?: string }
const base = "/tenant/auth/security-policy";
export async function fetchTenantSecurity(signal?: AbortSignal): Promise<TenantSecurityConfiguration> { return (await axiosClient.get(base, { signal })).data.data; }
export async function saveTenantSecurity(mfaMode: TenantMFAMode, version: number, password: string, code: string): Promise<TenantSecurityPolicy> { return (await axiosClient.put(base, { mfaMode, version, password, code: code.trim() })).data.data; }
export async function fetchTenantSecurityHistory(cursor: string, signal?: AbortSignal): Promise<TenantSecurityHistory> { return (await axiosClient.get(`${base}/history${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { signal })).data.data; }
export function tenantSecurityErrorMessage(error: unknown): string {
  const code = getMFAErrorCode(error);
  if (isMFASessionExpired(error) || code?.startsWith("mfa_")) return mfaErrorMessage(error);
  switch (code) {
    case PLAN_UPGRADE_REQUIRED: return PLAN_UPGRADE_MESSAGE;
    case "security_policy_changed": return "Workspace security changed. Reload the settings before saving again.";
    case "security_reauthentication_required": return "Enroll in two-factor authentication, then verify a fresh code to change workspace security.";
    case "security_enrollment_unavailable": return "MFA enrollment must be available before a workspace requirement can be enabled.";
    case "security_policy_forbidden": return "Only workspace owners and administrators can manage this policy.";
    default: return "Workspace security could not be updated. Please try again.";
  }
}
export function tenantMFAModeLabel(mode: string): string {
  switch (mode) { case "off": return "Optional for everyone"; case "admins": return "Workspace owners and admins"; case "all": return "All workspace members"; default: return "Unrecognized policy"; }
}
