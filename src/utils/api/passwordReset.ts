import { axiosClient } from "./axiosClient";

const base = "/tenant/auth/password-reset";

export async function fetchPasswordResetEnabled(signal?: AbortSignal): Promise<boolean> {
  return (await axiosClient.get(base, { signal })).data.data?.enabled === true;
}
export async function requestPasswordReset(email: string): Promise<void> {
  await axiosClient.post(`${base}/request`, { email });
}
export async function completePasswordReset(token: string, password: string): Promise<void> {
  await axiosClient.post(`${base}/complete`, { token, password });
}

export function passwordResetErrorCode(error: unknown): string | undefined {
  return (error as { response?: { data?: { data?: { code?: string } } } })?.response?.data?.data?.code;
}
export function passwordResetErrorMessage(error: unknown): string {
  if ((error as { response?: { status?: number } })?.response?.status === 429) return "Too many attempts. Please wait and try again.";
  switch (passwordResetErrorCode(error)) {
    case "password_reset_disabled": return "Password reset is not available. Contact your workspace administrator.";
    case "password_reset_invalid_request": return "Check your details and try again.";
    case "password_reset_weak_password": return "Use a password between 8 and 72 characters.";
    case "password_reset_invalid": return "This link has expired or was already used. Request a new one.";
    default: return "Something went wrong. Please try again.";
  }
}
