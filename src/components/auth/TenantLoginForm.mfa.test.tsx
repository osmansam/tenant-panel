// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { TenantLoginForm } from "./TenantLoginForm";

const state = vi.hoisted(() => ({ login: vi.fn(), onError: undefined as undefined | ((error: unknown) => void) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
vi.mock("../../utils/api/auth", () => ({
  useTenantLogin: (_: unknown, onError: (error: unknown) => void) => { state.onError = onError; return { tenantLogin: state.login }; },
  useGoogleLogin: () => ({ initiateGoogleLogin: vi.fn() }),
}));
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

it("requests the second factor without treating password verification as a completed login", async () => {
  const user = userEvent.setup();
  render(<TenantLoginForm />);
  await user.type(screen.getByLabelText(/^Email/), "owner@example.test");
  await user.type(screen.getByLabelText(/^Password/), "correct-password");
  await user.click(screen.getByRole("button", { name: "Login" }));
  act(() => state.onError?.({ response: { data: { data: { code: "mfa_required" } } } }));
  const factor = screen.getByLabelText("Authenticator or recovery code");
  expect(factor).toHaveAttribute("autocomplete", "one-time-code");
  expect(factor).toHaveFocus();
  expect(localStorage.getItem("loggedIn")).toBeNull();
  await user.type(factor, " 123456 ");
  fireEvent.submit(screen.getByTestId("tenant-login-form"));
  expect(state.login).toHaveBeenLastCalledWith({ email: "owner@example.test", password: "correct-password", mfaCode: "123456" });
  act(() => state.onError?.({ response: { data: { data: { code: "mfa_invalid_code" } } } }));
  expect(screen.getByRole("alert")).toHaveTextContent("invalid or has already been used");
  expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();
});

it("clears a pending factor when the account identity changes", async () => {
  const user = userEvent.setup(); render(<TenantLoginForm />);
  act(() => state.onError?.({ response: { data: { data: { code: "mfa_required" } } } }));
  await user.type(screen.getByLabelText("Authenticator or recovery code"), "123456");
  await user.type(screen.getByLabelText(/^Email/), "another@example.test");
  expect(screen.queryByLabelText("Authenticator or recovery code")).not.toBeInTheDocument();
});
