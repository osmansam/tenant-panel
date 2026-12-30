import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Location, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useUserContext } from "../../context/User.context";
import { emitCurrentProjectChange } from "../../hooks/useCurrentProject";
// import { Routes } from "../../navigation/constants";
import { get, post } from "./index";
import { withManagementLogout } from "./axiosClient";

interface LoginError {
  response: {
    data: {
      message: string;
      statusCode: number;
    };
  };
}

export type LoginCredentials = Record<string, any>;

import type { Tenant, User } from "../../types";
import { logger } from "../logger";

export interface LoginResponse {
  token: string;
  user: User;
}

// Tenant authentication types
export interface TenantLoginCredentials {
  email: string;
  password: string;
  mfaCode?: string;
}

export interface TenantRegisterCredentials {
  email: string;
  password: string;
  name: string;
  tenantName: string;
  tenantSlug: string;
}

export interface TenantUser {
  id: string;
  email: string;
  name: string;
}

export interface TenantLoginResponse {
  status: number;
  message: string;
  data: {
    user: TenantUser;
    tenant: Tenant;
    allTenants: Tenant[];
    roles: string[];
    mfaEnrollmentRequired?: boolean;
  };
}

export interface GoogleLoginResponse extends TenantLoginResponse {}

async function loginMethod(payload: LoginCredentials) {
  return post<LoginCredentials, LoginResponse>({
    path: "/auth/login",
    payload,
  });
}

export function useLogin(
  location?: Location,
  onError?: (error: unknown) => void
) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();
  const { mutate: login } = useMutation<
    LoginResponse,
    LoginError,
    LoginCredentials
  >({
    mutationFn: loginMethod,
    // We are updating tables query data with new item
    onSuccess: async (response: LoginResponse) => {
      const { user } = response;
      toast.success(t("Logged in successfully"));
      localStorage.setItem("loggedIn", "true");
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
        setUser(user);
      }
      const target = location
        ? `${location.pathname}${location.search}`
        : // : Routes.HOME; // If no location is provided, redirect to home page
          "/";
      navigate(target);
    },

    onError,
  });
  return { login };
}

async function logoutMethod() {
  return post<undefined, { success: boolean }>({
    path: "/auth/logout",
    payload: undefined,
  });
}

export function useLogout(onError?: (error: unknown) => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setUser } = useUserContext();
  const { mutateAsync: logout } = useMutation({
    mutationFn: logoutMethod,
    onSuccess: () => {
      localStorage.clear();
      localStorage.setItem("loggedOut", "true");
      setTimeout(() => localStorage.removeItem("loggedOut"), 500);
      setUser(undefined);
      queryClient.clear();
      navigate("/login");
    },
    onError,
  });

  return { logout };
}

// Tenant Authentication Methods
async function tenantLoginMethod(payload: TenantLoginCredentials) {
  return post<TenantLoginCredentials, TenantLoginResponse>({
    path: "/tenant/auth/login",
    payload,
  });
}

export function useTenantLogin(
  location?: Location,
  onError?: (error: unknown) => void
) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();
  const queryClient = useQueryClient();
  const { mutate: tenantLogin } = useMutation<
    TenantLoginResponse,
    LoginError,
    TenantLoginCredentials
  >({
    mutationFn: tenantLoginMethod,
    onSuccess: async (response: TenantLoginResponse) => {
      const { data } = response;
      const { user, tenant, allTenants, roles } = data;
      queryClient.clear();
      localStorage.removeItem("currentProject");
      localStorage.setItem("loggedIn", "true");
      toast.success(t("Logged in successfully"));

      if (user) {
        // Create extended user object with tenant info
        const extendedUser: User = {
          id: user.id,
          _id: user.id,
          email: user.email,
          name: user.name,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          role: roles[0] || "user",
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          roleScope: "tenant",
          roles,
          allTenants,
          mfaEnrollmentRequired: data.mfaEnrollmentRequired === true,
        };
        localStorage.setItem("user", JSON.stringify(extendedUser));
        localStorage.setItem("currentTenant", JSON.stringify(tenant));
        setUser(extendedUser);
      }

      const target = data.mfaEnrollmentRequired ? "/account/security" : location ? `${location.pathname}${location.search}` : "/";
      navigate(target);
    },
    onError,
  });

  return { tenantLogin };
}

async function tenantRegisterMethod(payload: TenantRegisterCredentials) {
  return post<TenantRegisterCredentials, TenantLoginResponse>({
    path: "/tenant/auth/register",
    payload,
  });
}

export function useTenantRegister(
  location?: Location,
  onError?: (error: unknown) => void
) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();
  const queryClient = useQueryClient();
  const { mutate: tenantRegister } = useMutation<
    TenantLoginResponse,
    LoginError,
    TenantRegisterCredentials
  >({
    mutationFn: tenantRegisterMethod,
    onSuccess: async (response: TenantLoginResponse) => {
      const { data } = response;
      const { user, tenant, allTenants, roles } = data;
      queryClient.clear();
      localStorage.removeItem("currentProject");
      toast.success(t("Account created and logged in successfully"));
      localStorage.setItem("loggedIn", "true");

      if (user) {
        // Create extended user object with tenant info
        const extendedUser: User = {
          id: user.id,
          _id: user.id,
          email: user.email,
          name: user.name,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          role: roles[0] || "user",
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          roleScope: "tenant",
          roles,
          allTenants,
        };
        localStorage.setItem("user", JSON.stringify(extendedUser));
        localStorage.setItem("currentTenant", JSON.stringify(tenant));
        setUser(extendedUser);
      }

      const target = location ? `${location.pathname}${location.search}` : "/";
      navigate(target);
    },
    onError,
  });

  return { tenantRegister };
}

async function googleLoginMethod() {
  // This will redirect to Google OAuth endpoint
  const response = await get<{ authUrl: string }>({
    path: "/tenant/auth/google",
  });
  return response;
}

export function useGoogleLogin(onError?: (error: unknown) => void) {
  const { mutate: initiateGoogleLogin } = useMutation<
    { authUrl: string },
    LoginError,
    void
  >({
    mutationFn: googleLoginMethod,
    onSuccess: (response) => {
      // Redirect to Google OAuth
      window.location.href = response.authUrl;
    },
    onError,
  });

  return { initiateGoogleLogin };
}

// Handle Google OAuth callback
async function handleGoogleCallbackMethod(code: string) {
  return post<{ code: string }, TenantLoginResponse>({
    path: "/tenant/auth/google/callback",
    payload: { code },
  });
}

export function useGoogleCallback(
  location?: Location,
  onError?: (error: unknown) => void
) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();
  const queryClient = useQueryClient();
  const { mutate: handleGoogleCallback } = useMutation<
    TenantLoginResponse,
    LoginError,
    string
  >({
    mutationFn: handleGoogleCallbackMethod,
    onSuccess: async (response: TenantLoginResponse) => {
      const { data } = response;
      const { user, tenant, allTenants, roles } = data;
      queryClient.clear();
      localStorage.removeItem("currentProject");
      toast.success(t("Logged in with Google successfully"));
      localStorage.setItem("loggedIn", "true");

      if (user) {
        // Create extended user object with tenant info
        const extendedUser: User = {
          id: user.id,
          _id: user.id,
          email: user.email,
          name: user.name,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          role: roles[0] || "user",
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          roleScope: "tenant",
          roles,
          allTenants,
        };
        localStorage.setItem("user", JSON.stringify(extendedUser));
        localStorage.setItem("currentTenant", JSON.stringify(tenant));
        setUser(extendedUser);
      }

      const target = location ? `${location.pathname}${location.search}` : "/";
      navigate(target);
    },
    onError,
  });

  return { handleGoogleCallback };
}

async function tenantLogoutMethod() {
  return withManagementLogout(async projectPaths => {
    const paths = new Set(projectPaths);
    try {
      const tenant = JSON.parse(localStorage.getItem("currentTenant") || "null");
      const project = JSON.parse(localStorage.getItem("currentProject") || "null");
      if (typeof tenant?.slug === "string" && tenant.slug &&
          typeof project?.slug === "string" && project.slug) {
        paths.add(`/${encodeURIComponent(tenant.slug)}/${encodeURIComponent(project.slug)}/tenant-auth/logout`);
      }
    } catch {
      // A malformed workspace cache must not prevent tenant logout.
    }

    // Keep the tenant session available until all project sessions are cleared.
    // Otherwise a partial logout can trigger automatic tenant expiry handling,
    // discarding the workspace needed to retry a failed project logout.
    const results = await Promise.allSettled([...paths].map(path =>
      post<undefined, { success: boolean }>({ path, payload: undefined })
    ));
    const failure = results.find(result => result.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
    await post<undefined, { success: boolean }>({ path: "/tenant/auth/logout", payload: undefined });
  });
}

export function useTenantLogout(onError?: (error: unknown) => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setUser } = useUserContext();
  const { mutateAsync: tenantLogout, isPending: isLoggingOut } = useMutation({
    mutationFn: tenantLogoutMethod,
    onSuccess: () => {
      localStorage.clear();
      localStorage.setItem("loggedOut", "true");
      setTimeout(() => localStorage.removeItem("loggedOut"), 500);
      setUser(undefined);
      queryClient.clear();
      emitCurrentProjectChange();
      navigate("/login", { replace: true });
    },
    onError,
  });

  return { tenantLogout, isLoggingOut };
}

// Refresh token functionality
async function refreshTokenMethod() {
  return post<undefined, { status: number; data: null }>({
    path: "/tenant/auth/refresh",
    payload: undefined,
  });
}

export function useRefreshToken(onError?: (error: unknown) => void) {
  const { setUser } = useUserContext();
  const { mutateAsync: refreshToken } = useMutation({
    mutationFn: refreshTokenMethod,
    onError: (error) => {
      // If refresh fails, logout user
      localStorage.clear();
      setUser(undefined);
      window.location.href = "/login";
      if (onError) onError(error);
    },
  });

  return { refreshToken };
}

// Switch to project functionality
export interface SwitchToProjectRequest {
  projectId: string;
}

export interface SwitchToProjectResponse {
  status: number;
  message: string;
  data: {
    project: {
      id: string;
      tenantId: string;
      tenantSlug: string;
      name: string;
      slug: string;
      isActive: boolean;
      createdAt: string;
      updatedAt: string;
    };
    roles: string[];
  };
}

async function switchToProjectMethod(payload: SwitchToProjectRequest) {
  return post<SwitchToProjectRequest, SwitchToProjectResponse>({
    path: "/tenant/auth/switch-project",
    payload,
  });
}

export function useSwitchToProject(onError?: (error: unknown) => void) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();
  const queryClient = useQueryClient();
  const { mutate: switchToProject, isPending: isSwitching } = useMutation<
    SwitchToProjectResponse,
    LoginError,
    SwitchToProjectRequest
  >({
    mutationFn: switchToProjectMethod,
    onSuccess: async (response: SwitchToProjectResponse) => {
      const { data } = response;
      const { project, roles } = data;
      queryClient.clear();

      // Update user context with project information
      const currentUserData = localStorage.getItem("user");
      if (currentUserData) {
        const currentUser = JSON.parse(currentUserData);
        const updatedUser = {
          ...currentUser,
          projectId: project.id,
          projectName: project.name,
          projectSlug: project.slug,
          roles,
          roleScope: "project" as const,
        };
        localStorage.setItem("user", JSON.stringify(updatedUser));
        localStorage.setItem("currentProject", JSON.stringify(project));
        setUser(updatedUser);
        emitCurrentProjectChange();
      }

      toast.success(t("Switched to project successfully"));

      // Navigate to collections page after switching
      navigate("/collections");
    },
    onError,
  });

  return { switchToProject, isSwitching };
}

// Switch back to tenant context
export function useSwitchBackToTenant(onError?: (error: unknown) => void) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useUserContext();

  const queryClient = useQueryClient();
  const switchBackToTenant = async (): Promise<boolean> => {
    // Get the current user and tenant data to reconstruct tenant context
    const currentUserData = localStorage.getItem("user");
    const currentTenantData = localStorage.getItem("currentTenant");

    if (currentUserData && currentTenantData) {
      try {
        const currentUser = JSON.parse(currentUserData);
        const currentTenant = JSON.parse(currentTenantData);

        const session = await get<{
          authenticated: boolean;
          tenantId: string;
          user: { id: string };
          roles: string[];
          mfaEnrollmentRequired?: boolean;
        }>({ path: "/tenant/auth/session" });
        if (localStorage.getItem("user") !== currentUserData ||
            localStorage.getItem("currentTenant") !== currentTenantData) return false;
        if (!session.authenticated || session.tenantId !== currentTenant.id ||
            session.user?.id !== (currentUser.id || currentUser._id) ||
            !Array.isArray(session.roles) || !session.roles.every(role => typeof role === "string")) {
          throw new Error("The tenant session does not match this workspace");
        }

        // Update user context to remove project information and restore tenant context
        const updatedUser = {
          id: currentUser.id || currentUser._id,
          _id: currentUser.id || currentUser._id,
          email: currentUser.email,
          name: currentUser.name,
          isActive: true,
          createdAt: currentUser.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          role: currentUser.role || "user",
          tenantId: currentTenant.id,
          tenantName: currentTenant.name,
          tenantSlug: currentTenant.slug,
          projectId: undefined,
          projectName: undefined,
          projectSlug: undefined,
          roles: session.roles,
          roleScope: "tenant" as const,
          allTenants: currentUser.allTenants || [],
          mfaEnrollmentRequired: session.mfaEnrollmentRequired === true,
        };

        // Update localStorage and user context first
        localStorage.setItem("user", JSON.stringify(updatedUser));
        localStorage.removeItem("currentProject");
        queryClient.clear();
        setUser(updatedUser);
        emitCurrentProjectChange();

        toast.success(t("Switched back to tenant context"));
        await navigate(session.mfaEnrollmentRequired ? "/account/security" : "/projects");
        return true;
      } catch (parseError) {
        logger.error("Unable to restore tenant workspace:", parseError);
        toast.error(t("Failed to switch back to tenant context"));
        if (onError) onError(parseError);
        return false;
      }
    } else {
      // If no user or tenant data, something is wrong - redirect to login
      logger.warn("Missing user or tenant data when switching back");
      localStorage.clear();
      setUser(undefined);
      await navigate("/login");
      return false;
    }
  };

  return { switchBackToTenant };
}

export async function switchManagementTenant(tenantId:string){
 const response=await post<{tenantId:string},TenantLoginResponse>({path:'/tenant/auth/switch-tenant',payload:{tenantId}});
 const {user,tenant,roles,allTenants}=response.data;
 if(tenant.id!==tenantId)throw new Error('Tenant switch mismatch');
 const context={...user,_id:user.id,tenantId:tenant.id,tenantName:tenant.name,tenantSlug:tenant.slug,roles,role:roles[0],roleScope:'tenant',allTenants,mfaEnrollmentRequired:response.data.mfaEnrollmentRequired===true};
 localStorage.removeItem('currentProject');localStorage.setItem('currentTenant',JSON.stringify(tenant));localStorage.setItem('user',JSON.stringify(context));emitCurrentProjectChange();
 return context;
}
