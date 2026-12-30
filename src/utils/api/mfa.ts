import { axiosClient } from "./axiosClient";
import { getMFAErrorCode, isMFASessionExpired, MANAGEMENT_SESSION_EXPIRED_MESSAGE, PLAN_UPGRADE_MESSAGE, PLAN_UPGRADE_REQUIRED } from "../mfaErrors";
export { getMFAErrorCode, isMFASessionExpired };

export interface MFAStatus { enabled: boolean; available: boolean; recoveryCodesRemaining: number; upgradeRequired?: boolean }
export interface MFAEnrollment { id: string; secret: string; otpauthUrl: string; qrCodeDataUrl: string; expiresAt: string }
export interface MFAChangeResult { recoveryCodes?: string[]; signInRequired: boolean }
const base = "/tenant/auth/mfa";

export async function fetchMFAStatus(signal?: AbortSignal): Promise<MFAStatus> {
  return (await axiosClient.get(base, { signal })).data.data;
}
export async function beginMFAEnrollment(password: string): Promise<MFAEnrollment> {
  return (await axiosClient.post(`${base}/enroll`, { password })).data.data;
}
export async function confirmMFAEnrollment(enrollmentId: string, code: string): Promise<MFAChangeResult> {
  return (await axiosClient.post(`${base}/confirm`, { enrollmentId, code })).data.data;
}
export async function disableMFA(password: string, code: string): Promise<MFAChangeResult> {
  return (await axiosClient.post(`${base}/disable`, { password, code })).data.data;
}
export async function regenerateMFARecoveryCodes(password: string, code: string): Promise<MFAChangeResult> {
  return (await axiosClient.post(`${base}/recovery-codes`, { password, code })).data.data;
}

export function mfaErrorMessage(error: unknown): string {
  if (isMFASessionExpired(error)) return MANAGEMENT_SESSION_EXPIRED_MESSAGE;
  switch (getMFAErrorCode(error)) {
    case PLAN_UPGRADE_REQUIRED: return PLAN_UPGRADE_MESSAGE;
    case "mfa_required": return "Enter your authenticator code or a recovery code.";
    case "mfa_invalid_code": return "The verification code is invalid or has already been used.";
    case "mfa_rate_limited": return "Too many verification attempts. Try again in five minutes.";
    case "mfa_enrollment_expired": return "Enrollment expired or was replaced. Start setup again.";
    case "mfa_reauthentication_failed": return "Your password could not be verified.";
    case "mfa_state_changed": return "Security settings changed. Sign in again and retry.";
    case "mfa_already_enabled": return "Two-factor authentication is already enabled.";
    default: return "The security request could not be completed. Please try again.";
  }
}
