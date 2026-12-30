import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logout } from "../auth";
import { axiosClient, selectManagementRefreshPath, withManagementLogout } from "./axiosClient";

vi.mock("../auth", () => ({ logout: vi.fn() }));

const originalAdapter = axios.defaults.adapter;
const originalClientAdapter = axiosClient.defaults.adapter;
const originalBaseURL = axiosClient.defaults.baseURL;

function reply(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return { config, status, data, statusText: String(status), headers: {} };
}

function unauthorized(config: InternalAxiosRequestConfig, message = "Access expired") {
  return new AxiosError(message, AxiosError.ERR_BAD_REQUEST, config, undefined, reply(config, 401, { message }));
}

function useAdapter(adapter: AxiosAdapter) {
  axios.defaults.adapter = adapter;
  axiosClient.defaults.adapter = adapter;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VITE_API_URL", "https://api.example/api/v1/");
  axiosClient.defaults.baseURL = "https://api.example/api/v1/";
});

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  axiosClient.defaults.adapter = originalClientAdapter;
  axiosClient.defaults.baseURL = originalBaseURL;
  vi.unstubAllEnvs();
});

describe("management refresh identity selection", () => {
  it.each([
    ["/tenant/auth/login", null],
    ["/tenant/auth/sso/config", "/tenant/auth/refresh"],
    ["/tenant/auth/sso/account", "/tenant/auth/refresh"],
    ["/tenant/auth/sso/start", null],
    ["/tenant/auth/sso/callback", null],
    ["/tenant/auth/sso/complete", null],
    ["/tenant/auth/sso/link", null],
    ["/tenant/auth/sso/unlink", null],
    ["/tenant/auth/mfa", "/tenant/auth/refresh"],
    ["/tenant/auth/mfa/enroll", null],
    ["/tenant/auth/mfa/confirm", null],
    ["/tenant/auth/mfa/disable", null],
    ["/tenant/auth/mfa/recovery-codes", null],
    ["/tenant/auth/register", null],
    ["/tenant/auth/google/callback", null],
    ["/tenant/auth/logout", null],
    ["/tenant/auth/refresh", null],
    ["/tenant/auth/session", "/tenant/auth/refresh"],
    ["/api/v1/tenant/auth/me", "/tenant/auth/refresh"],
    ["/tenant/projects", "/tenant/auth/refresh"],
    ["/acme/shop/container", "/acme/shop/tenant-auth/refresh"],
    ["/acme/shop/domains", "/acme/shop/tenant-auth/refresh"],
    ["/tenant/shop/domains/d/verify", "/tenant/shop/tenant-auth/refresh"],
    ["/acme/shop/tenant-auth/refresh", null],
    ["/acme/shop/auth/login", null],
    ["/acme/shop/auth/session", null],
  ])("selects the correct identity for %s", (path, expected) => {
    expect(selectManagementRefreshPath(path)).toBe(expected);
  });
});

describe("management refresh requests", () => {
  it("returns rejected MFA codes without retrying the code or logging out", async () => {
    const paths: string[] = [];
    useAdapter(async config => {
      paths.push(new URL(axios.getUri(config)).pathname);
      throw new AxiosError("Invalid verification code", AxiosError.ERR_BAD_REQUEST, config, undefined, reply(config, 401, { data: { code: "mfa_invalid_code" } }));
    });
    await expect(axiosClient.post("/tenant/auth/mfa/confirm", { enrollmentId: "setup", code: "123456" })).rejects.toMatchObject({ code: "ERR_BAD_REQUEST", response: { status: 401, data: { data: { code: "mfa_invalid_code" } } } });
    expect(paths).toEqual(["/api/v1/tenant/auth/mfa/confirm"]);
    expect(logout).not.toHaveBeenCalled();
  });

  it.each([
    "/tenant/auth/mfa/enroll",
    "/tenant/auth/mfa/confirm",
    "/tenant/auth/mfa/disable",
    "/tenant/auth/mfa/recovery-codes",
    "/api/v1/tenant/auth/mfa/confirm/?source=security",
  ])("classifies an expired MFA session at %s without replaying the mutation", async path => {
    const requests: string[] = [];
    useAdapter(async config => {
      requests.push(config.url!);
      throw new AxiosError("Unauthorized", AxiosError.ERR_BAD_REQUEST, config, undefined, reply(config, 401, { error: "Management session expired or revoked" }));
    });
    await expect(axiosClient.post(path, { code: "123456" })).rejects.toMatchObject({
      code: "ERR_MANAGEMENT_SESSION_EXPIRED",
      message: "Your session expired. Sign in again before changing account security.",
      config: { url: path, method: "post" },
      response: { status: 401, data: { error: "Management session expired or revoked" } },
    });
    expect(requests).toEqual([path]);
    expect(logout).not.toHaveBeenCalled();
  });

  it.each(["mfa_required", "mfa_reauthentication_failed"])("preserves %s as a form error", async code => {
    let requests = 0;
    useAdapter(async config => {
      requests++;
      throw new AxiosError("Verification failed", AxiosError.ERR_BAD_REQUEST, config, undefined, reply(config, 401, { data: { code } }));
    });
    await expect(axiosClient.post("/tenant/auth/mfa/disable", {})).rejects.toMatchObject({ code: "ERR_BAD_REQUEST", response: { data: { data: { code } } } });
    expect(requests).toBe(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it("preserves case-sensitive authored field names inside historical values", async () => {
    const snapshot = { First_Name: "Ada", "profile.city": "Austin", Nested: [{ Custom_Field: true }] };
    useAdapter(async config => reply(config, 200, { items: [{ changes: [{ field: "profile", before: snapshot, after: { First_Name: "Ada Lovelace" } }] }] }));
    const response = await axiosClient.get("/acme/shop/admin/audit-logs/records/customers/aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(response.data.items[0].changes[0].before).toEqual(snapshot);
    expect(response.data.items[0].changes[0].after).toEqual({ First_Name: "Ada Lovelace" });
  });

  it("returns invalid login credentials without refreshing or redirecting to logout", async () => {
    const paths: string[] = [];
    useAdapter(async (config) => {
      paths.push(new URL(axios.getUri(config)).pathname);
      throw unauthorized(config, config.url?.includes("refresh") ? "Refresh expired" : "Invalid credentials");
    });

    await expect(axiosClient.post("/tenant/auth/login", { email: "user@example.com", password: "incorrect" }))
      .rejects.toMatchObject({ response: { data: { message: "Invalid credentials" } } });
    expect(paths).toEqual(["/api/v1/tenant/auth/login"]);
    expect(logout).not.toHaveBeenCalled();
  });

  it("recovers a tenant session with a correctly joined refresh URL and cookies", async () => {
    const paths: string[] = [];
    let sessionAttempts = 0;
    useAdapter(async (config) => {
      const path = new URL(axios.getUri(config)).pathname;
      paths.push(path);
      expect(config.withCredentials).toBe(true);
      if (path.endsWith("/refresh")) return reply(config, 200, { status: 200 });
      if (sessionAttempts++ === 0) throw unauthorized(config);
      return reply(config, 200, { authenticated: true });
    });

    const response = await axiosClient.get("/tenant/auth/session");
    expect(response.data.authenticated).toBe(true);
    expect(paths).toEqual(["/api/v1/tenant/auth/session", "/api/v1/tenant/auth/refresh", "/api/v1/tenant/auth/session"]);
  });

  it("keeps simultaneous tenant and project refreshes in their own identities", async () => {
    const refreshed: string[] = [];
    const attempts = new Set<string>();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    useAdapter(async (config) => {
      const path = new URL(axios.getUri(config)).pathname;
      if (path.endsWith("/refresh")) {
        refreshed.push(path);
        await gate;
        return reply(config, 200, {});
      }
      if (!attempts.has(path)) { attempts.add(path); throw unauthorized(config); }
      return reply(config, 200, { ok: true });
    });

    const requests = Promise.all([
      axiosClient.get("/tenant/projects"),
      axiosClient.get("/acme/shop/container"),
    ]);
    try {
      await vi.waitFor(() => expect(refreshed).toHaveLength(2), { timeout: 500 });
    } finally { release(); }
    await requests;
    expect(refreshed.sort()).toEqual(["/api/v1/acme/shop/tenant-auth/refresh", "/api/v1/tenant/auth/refresh"]);
  });

  it("does not sign out the tenant when only a project management refresh fails", async () => {
    useAdapter(async (config) => { throw unauthorized(config); });
    await expect(axiosClient.get("/acme/shop/container")).rejects.toMatchObject({ response: { status: 401 } });
    expect(logout).not.toHaveBeenCalled();
  });

  it("shares one refresh between simultaneous requests within the same project", async () => {
    let refreshCount = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const attempts = new Set<string>();
    useAdapter(async (config) => {
      const path = new URL(axios.getUri(config)).pathname;
      if (path.endsWith("/refresh")) { refreshCount++; await gate; return reply(config, 200, {}); }
      if (!attempts.has(path)) { attempts.add(path); throw unauthorized(config); }
      return reply(config, 200, { ok: true });
    });
    const requests = Promise.all([axiosClient.get("/acme/shop/container"), axiosClient.get("/acme/shop/roles")]);
    try {
      await vi.waitFor(() => expect(refreshCount).toBe(1), { timeout: 500 });
    } finally { release(); }
    const responses = await requests;
    expect(responses.every(({ data }) => data.ok)).toBe(true);
    expect(refreshCount).toBe(1);
  });

  it("ends the tenant session when its own refresh is rejected", async () => {
    useAdapter(async (config) => { throw unauthorized(config); });
    await expect(axiosClient.get("/tenant/projects")).rejects.toMatchObject({ response: { status: 401 } });
    expect(logout).toHaveBeenCalledWith(true, "Session expired");
  });
});


describe("logout ordering", () => {
  it.each(["confirm", "disable", "recovery-codes", "confirm/", "recovery-codes/?source=security"])("drains MFA %s before clearing the replacement session", async operation => {
    let release!: () => void;
    const gate = new Promise<void>(done => { release = done; });
    let started = false;
    const paths: string[] = [];
    useAdapter(async config => {
      paths.push(config.url!);
      if (config.url === `/tenant/auth/mfa/${operation}`) { started = true; await gate; }
      return reply(config, 200, { data: { signInRequired: false } });
    });
    const changing = axiosClient.post(`/tenant/auth/mfa/${operation}`).catch(error => error);
    await vi.waitFor(() => expect(started).toBe(true));
    const pendingLogout = withManagementLogout(async () => { await axiosClient.post("/tenant/auth/logout"); });
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(paths).not.toContain("/tenant/auth/logout");
    } finally { release(); await pendingLogout; }
    expect(axios.isCancel(await changing)).toBe(true);
    expect(paths.at(-1)).toBe("/tenant/auth/logout");
  });

  it("drains a delayed refresh before clearing cookies and suppresses its result", async () => {
    let release!: () => void;
    const gate = new Promise<void>(done => { release = done; });
    const paths: string[] = [];
    let cookieActive = false;
    useAdapter(async config => {
      const path = config.url!;
      paths.push(path);
      expect(config.withCredentials).toBe(true);
      if (path.endsWith("/refresh")) {
        await gate;
        cookieActive = true;
        return reply(config, 200, {});
      }
      if (path.endsWith("/logout")) {
        cookieActive = false;
        return reply(config, 200, {});
      }
      throw unauthorized(config);
    });
    const request = axiosClient.get("/tenant/projects").catch(error => error);
    await vi.waitFor(() => expect(paths).toContain("/tenant/auth/refresh"));
    const pendingLogout = withManagementLogout(async () => { await axiosClient.post("/tenant/auth/logout"); });
    try {
      await Promise.resolve();
      expect(paths).not.toContain("/tenant/auth/logout");
    } finally { release(); }
    await pendingLogout;
    expect(axios.isCancel(await request)).toBe(true);
    expect(cookieActive).toBe(false);
    expect(logout).not.toHaveBeenCalled();
  });

  it("blocks new session mutations and refresh attempts while logout is pending", async () => {
    let release!: () => void;
    const gate = new Promise<void>(done => { release = done; });
    const paths: string[] = [];
    useAdapter(async config => {
      paths.push(config.url!);
      if (config.url?.endsWith("/logout")) { await gate; return reply(config, 200, {}); }
      throw unauthorized(config);
    });
    const pendingLogout = withManagementLogout(async () => { await axiosClient.post("/tenant/auth/logout"); });
    await vi.waitFor(() => expect(paths).toContain("/tenant/auth/logout"));
    try {
      for (const path of ["/tenant/auth/sso/start", "/tenant/auth/sso/link", "/tenant/auth/sso/unlink", "/tenant/auth/sso/complete", "/tenant/auth/refresh", "/tenant/auth/switch-project", "/tenant/auth/google/callback", "/tenant/auth/mfa/confirm", "/tenant/auth/mfa/disable", "/tenant/auth/mfa/recovery-codes"]) {
        await expect(axiosClient.post(path)).rejects.toMatchObject({ code: "ERR_CANCELED" });
      }
      await expect(axiosClient.get("/tenant/projects")).rejects.toMatchObject({ response: { status: 401 } });
      expect(paths).toEqual(["/tenant/auth/logout", "/tenant/projects"]);
    } finally { release(); await pendingLogout; }
  });

  it("includes a project session issued by a pending switch without applying the stale result", async () => {
    let release!: () => void;
    const gate = new Promise<void>(done => { release = done; });
    let started = false;
    useAdapter(async config => {
      started = true;
      await gate;
      return reply(config, 200, { data: { project: { tenant_slug: "acme", slug: "new-project" } } });
    });
    const switching = axiosClient.post("/tenant/auth/switch-project").catch(error => error);
    await vi.waitFor(() => expect(started).toBe(true));
    const clearSessions = vi.fn(async (_paths: readonly string[]) => {});
    const pendingLogout = withManagementLogout(clearSessions);
    release();
    await pendingLogout;
    expect(axios.isCancel(await switching)).toBe(true);
    expect(clearSessions).toHaveBeenCalledWith(expect.arrayContaining(["/acme/new-project/tenant-auth/logout"]));
  });

  it("permits session requests again after a failed logout so the user can retry", async () => {
    await expect(withManagementLogout(async () => { throw new Error("Offline"); })).rejects.toThrow("Offline");
    useAdapter(async config => reply(config, 200, {}));
    await expect(axiosClient.post("/tenant/auth/login")).resolves.toMatchObject({ status: 200 });
  });
});

it('recovers an expired project session through its project refresh cookie',async()=>{
 const paths:string[]=[];let attempts=0;useAdapter(async config=>{paths.push(config.url!);if(config.url?.endsWith('/refresh'))return reply(config,200,{});if(attempts++===0)throw unauthorized(config);return reply(config,200,{authenticated:true})});
 expect((await axiosClient.get('/acme/shop/tenant-auth/session')).data.authenticated).toBe(true);expect(paths).toEqual(['/acme/shop/tenant-auth/session','/acme/shop/tenant-auth/refresh','/acme/shop/tenant-auth/session']);expect(logout).not.toHaveBeenCalled();
});


describe("company SSO transport", () => {
 it.each(["link", "unlink"])("does not replay an expired %s reauthentication", async operation => {
  const paths: string[]=[];
  useAdapter(async config => { paths.push(config.url || ""); throw unauthorized(config); });
  await expect(axiosClient.post(`/tenant/auth/sso/${operation}`, { password:"secret",code:"123456" })).rejects.toMatchObject({code:"ERR_MANAGEMENT_SESSION_EXPIRED"});
  expect(paths).toEqual([`/tenant/auth/sso/${operation}`]); expect(logout).not.toHaveBeenCalled();
 });
 it("returns a local MFA challenge during company login without refreshing",async()=>{
  const paths: string[]=[];
  useAdapter(async config=>{paths.push(config.url || "");throw new AxiosError("MFA required",AxiosError.ERR_BAD_REQUEST,config,undefined,reply(config,401,{data:{code:"mfa_required"}}));});
  await expect(axiosClient.post("/tenant/auth/sso/complete",{})).rejects.toMatchObject({response:{data:{data:{code:"mfa_required"}}}});
  expect(paths).toEqual(["/tenant/auth/sso/complete"]);expect(logout).not.toHaveBeenCalled();
 });
 it.each(["start","link","unlink","complete"])("drains pending SSO %s before logout",async operation=>{
  let release!:()=>void; const gate=new Promise<void>(resolve=>{release=resolve;}); const paths:string[]=[];let started=false;
  useAdapter(async config=>{paths.push(config.url || "");if(config.url===`/tenant/auth/sso/${operation}`){started=true;await gate;}return reply(config,200,{});});
  const pending=axiosClient.post(`/tenant/auth/sso/${operation}`).catch(error=>error);
  await vi.waitFor(()=>expect(started).toBe(true));
  const exiting=withManagementLogout(async()=>{await axiosClient.post("/tenant/auth/logout");});
  try{expect(paths).not.toContain("/tenant/auth/logout");}finally{release();}
  await Promise.all([pending,exiting]);expect(paths.at(-1)).toBe("/tenant/auth/logout");
 });
});

it.each([undefined,"mfa_required","mfa_invalid_code"])("never replays an MFA-bearing policy update (%s)",async code=>{
 const paths:string[]=[];useAdapter(async config=>{paths.push(config.url || "");throw new AxiosError("Reauthentication required",AxiosError.ERR_BAD_REQUEST,config,undefined,reply(config,401,code?{data:{code}}:{}));});
 await expect(axiosClient.put("/tenant/auth/security-policy",{mfaMode:"all",version:0,password:"secret",code:"123456"})).rejects.toBeDefined();
 expect(paths).toEqual(["/tenant/auth/security-policy"]);expect(logout).not.toHaveBeenCalled();
});
it("allows safe security policy/history reads to select tenant refresh",()=>{
 expect(selectManagementRefreshPath("/tenant/auth/security-policy")).toBe("/tenant/auth/refresh");expect(selectManagementRefreshPath("/tenant/auth/security-policy/history?cursor=abc")).toBe("/tenant/auth/refresh");
});
