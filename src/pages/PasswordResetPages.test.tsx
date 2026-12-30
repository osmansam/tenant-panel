// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../utils/api/axiosClient", () => ({ axiosClient: api }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { ForgotPasswordLink } from "../components/auth/ForgotPasswordLink";
import ForgotPasswordPage from "./ForgotPasswordPage";
import ResetPasswordPage from "./ResetPasswordPage";

const failure = (code: string, status = 400) => ({ response: { status, data: { data: { code } } } });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
function show(page: JSX.Element) {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>);
}
function openLink(hash: string) {
  window.history.replaceState(null, "", `/reset-password${hash}`);
  show(<ResetPasswordPage />);
}
beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("forgot password", () => {
  it("shows the sign-in link only when the server can send reset emails", async () => {
    api.get.mockResolvedValueOnce({ data: { data: { enabled: false } } });
    show(<ForgotPasswordLink />);
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    api.get.mockResolvedValueOnce({ data: { data: { enabled: true } } });
    show(<ForgotPasswordLink />);
    expect(await screen.findByRole("link", { name: "Forgot your password?" })).toHaveAttribute("href", "/forgot-password");
  });

  it("does not say whether the account exists", async () => {
    api.post.mockResolvedValue({});
    show(<ForgotPasswordPage />);
    type("Email", " person@example.test ");
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If this account exists");
    expect(api.post).toHaveBeenCalledWith("/tenant/auth/password-reset/request", { email: "person@example.test" });
  });

  it("keeps the address after a failure so the person can retry", async () => {
    api.post.mockRejectedValue(failure("password_reset_unavailable", 503));
    show(<ForgotPasswordPage />);
    type("Email", "person@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please try again");
    expect(screen.getByLabelText("Email")).toHaveValue("person@example.test");
  });
});

describe("choose a new password", () => {
  it("removes the secret from the address bar and never stores it", async () => {
    api.post.mockResolvedValue({});
    openLink("#raw-secret");
    expect(window.location.hash).toBe("");
    type("New password", "new-password");
    type("Repeat new password", "new-password");
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("status")).toHaveTextContent("all devices were signed out");
    expect(api.post).toHaveBeenCalledWith("/tenant/auth/password-reset/complete", { token: "raw-secret", password: "new-password" });
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(JSON.stringify(localStorage)).not.toContain("raw-secret");
  });

  it.each([["short", "short", "between 8 and 72"], ["ş".repeat(40), "ş".repeat(40), "between 8 and 72"], ["new-password", "different", "do not match"]])("rejects %s before sending", async (password, confirmation, message) => {
    openLink("#raw-secret");
    type("New password", password);
    type("Repeat new password", confirmation);
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(api.post).not.toHaveBeenCalled();
  });

  it("offers a new link when this one is missing or spent", async () => {
    openLink("");
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
  });

  it("replaces the form after the server rejects the link", async () => {
    api.post.mockRejectedValue(failure("password_reset_invalid", 410));
    openLink("#spent");
    type("New password", "new-password");
    type("Repeat new password", "new-password");
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("link", { name: "Request a new link" })).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });
});
