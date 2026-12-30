export const MANAGEMENT_SESSION_EXPIRED_ERROR_CODE = "ERR_MANAGEMENT_SESSION_EXPIRED";
export const MANAGEMENT_SESSION_EXPIRED_MESSAGE = "Your session expired. Sign in again before changing account security.";

export function getMFAErrorCode(error: unknown): string | undefined {
  const code = (error as { response?: { data?: { data?: { code?: unknown } } } })?.response?.data?.data?.code;
  return typeof code === "string" ? code : undefined;
}

export const PLAN_UPGRADE_REQUIRED = "plan_upgrade_required";
export const PLAN_UPGRADE_MESSAGE = "Your workspace plan does not include this feature. Upgrade to use it.";

// Factor and password failures also use 401. They remain correctable form
// errors; an authentication 401 has no MFA business code and requires sign-in.
export function isMFASessionExpired(error: unknown): boolean {
  const failure = error as { code?: string; response?: { status?: number } } | undefined;
  if (failure?.code === MANAGEMENT_SESSION_EXPIRED_ERROR_CODE) return true;
  return failure?.response?.status === 401 && !getMFAErrorCode(error)?.startsWith("mfa_");
}
