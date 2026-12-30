import { expect, it } from "vitest";
import { getMFAErrorCode, isMFASessionExpired, mfaErrorMessage } from "./mfa";

it("explains an already-enabled factor instead of giving a generic failure", () => {
  expect(mfaErrorMessage({ response: { status: 409, data: { data: { code: "mfa_already_enabled" } } } })).toBe("Two-factor authentication is already enabled.");
});

it.each([
  [{ response: { status: 401, data: { error: "Session revoked" } } }, true],
  [{ response: { status: 401, data: { data: { code: "mfa_invalid_code" } } } }, false],
  [{ response: { status: 401, data: { data: { code: "mfa_required" } } } }, false],
  [{ response: { status: 401, data: { data: { code: "mfa_reauthentication_failed" } } } }, false],
  [{ response: { status: 503 } }, false],
  [{ response: { status: 401, data: { data: { code: 42 } } } }, true],
  [undefined, false],
  [{ code: "ERR_MANAGEMENT_SESSION_EXPIRED" }, true],
] as const)("distinguishes expired sessions from factor failures: %j", (error, expected) => {
  expect(isMFASessionExpired(error)).toBe(expected);
});

it("ignores malformed machine-readable error codes", () => {
  expect(getMFAErrorCode({ response: { data: { data: { code: 42 } } } })).toBeUndefined();
});
