// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios, { AxiosError, AxiosHeaders, type AxiosAdapter } from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { UserContextProvider, useUserContext } from "../context/User.context";
import SSOCallbackPage from "../pages/SSOCallbackPage";
import { axiosClient } from "../utils/api/axiosClient";
import { PrivateRoutes } from "./PrivateRoutes";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
const api = process.env.AUTOTABLE_SSO_TEST_API;

// Invoked by the backend's disposable Mongo integration test. No authentication
// endpoint is mocked: the adapter sends real HTTP requests and carries the API's
// cookies, including those replaced by SSO completion. Browser HTTPS/SameSite
// deployment behavior is a separate hosting check.
it.skipIf(!api)("keeps completed company sign-in on the protected projects route using the real session API", async () => {
  const oldAdapter = axiosClient.defaults.adapter, oldBase = axiosClient.defaults.baseURL;
  const cookies: Record<string, string> = JSON.parse(process.env.AUTOTABLE_SSO_TEST_COOKIES || "{}");
  const requests: Array<{ path: string; status: number }> = [];
  const adapter: AxiosAdapter = async config => {
    const address = new URL(axios.getUri(config));
    if (address.origin !== new URL(api!).origin || address.hostname !== "127.0.0.1") throw new Error("Only the disposable local API is permitted");
    const headers = new Headers();
    for (const [name, value] of Object.entries(config.headers.toJSON())) if (value !== undefined && value !== null) headers.set(name, String(value));
    headers.set("Origin", "https://panel.example.test");
    headers.set("Cookie", Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; "));
    const response = await fetch(address, { method: config.method?.toUpperCase(), headers, body: typeof config.data === "string" ? config.data : undefined });
    for (const cookie of (response.headers.get("set-cookie") || "").split(/,(?=\s*[\w-]+=)/)) {
      const pair = cookie.split(";", 1)[0], split = pair.indexOf("=");
      if (split > 0) { const name = pair.slice(0, split).trim(), value = pair.slice(split + 1); if (value) cookies[name] = value; else delete cookies[name]; }
    }
    const data: unknown = await response.json();
    requests.push({ path: address.pathname, status: response.status });
    const result = { config, status: response.status, statusText: response.statusText, headers: new AxiosHeaders(Object.fromEntries(response.headers)), data };
    if (!response.ok) throw new AxiosError("Disposable API rejected request", AxiosError.ERR_BAD_REQUEST, config, undefined, result);
    return result;
  };
  axiosClient.defaults.adapter = adapter; axiosClient.defaults.baseURL = api;
  localStorage.clear();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Projects() { const { user } = useUserContext(); return <><h1>Verified projects</h1><p>{user?.email}</p></>; }
  const view = render(<QueryClientProvider client={client}><UserContextProvider><MemoryRouter initialEntries={["/auth/sso/callback"]}><Routes>
    <Route path="/auth/sso/callback" element={<SSOCallbackPage />} />
    <Route element={<PrivateRoutes />}><Route path="/projects" element={<Projects />} /></Route>
    <Route path="/login" element={<h1>Returned to password login</h1>} />
  </Routes></MemoryRouter></UserContextProvider></QueryClientProvider>);
  try {
    await userEvent.click(screen.getByRole("button", { name: "Finish company sign-in" }));
    expect(await screen.findByRole("heading", { name: "Verified projects" }, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText("owner@example.test")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Returned to password login" })).not.toBeInTheDocument();
    expect(requests).toEqual([
      { path: "/api/v1/tenant/auth/sso/complete", status: 200 },
      { path: "/api/v1/tenant/auth/session", status: 200 },
      { path: "/api/v1/tenant/auth/me", status: 200 },
    ]);
  } finally { view.unmount(); client.clear(); localStorage.clear(); axiosClient.defaults.adapter = oldAdapter; axiosClient.defaults.baseURL = oldBase; }
}, 20000);
