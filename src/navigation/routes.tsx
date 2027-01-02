import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { RouteErrorBoundary } from "../common/RouteErrorBoundary";
import { RouteLoading } from "../common/RouteLoading";
import { NotFoundPage } from "../pages/NotFoundPage";
import { systemRoutes } from "./constants";

const AcceptProjectInvitationPage = lazy(() => import("../pages/AcceptProjectInvitationPage"));
const ProjectMembersPage = lazy(() => import("../pages/ProjectMembersPage"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const LoginPage = lazy(() => import("../pages/LoginPage"));
const ForgotPasswordPage = lazy(() => import("../pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("../pages/ResetPasswordPage"));
const RegisterPage = lazy(() => import("../pages/RegisterPage"));
const ProjectsPage = lazy(() => import("../pages/ProjectsPage"));
const CollectionWorkspace = lazy(() => import("../pages/CollectionWorkspace"));
const CollectionsPage = lazy(() => import("../pages/CollectionsPage"));
const VisualBuilderPage = lazy(() => import("../pages/VisualBuilderPage"));
const PagesPage = lazy(() => import("../pages/PagesPage"));
const ExternalAPIsPage = lazy(() => import("../pages/ExternalAPIsPage"));
const IntegrationsPage = lazy(() => import("../pages/IntegrationsPage"));
const LocalizationPage = lazy(() => import("../pages/LocalizationPage"));
const ProjectDomainsPage = lazy(() => import("../pages/ProjectDomainsPage"));
const TenantBrandingPage = lazy(() => import("../pages/TenantBrandingPage"));
const PlanUsagePage = lazy(() => import("../pages/PlanUsagePage"));
const TenantSecurityPage = lazy(() => import("../pages/TenantSecurityPage"));
const TenantSSOPage = lazy(() => import("../pages/TenantSSOPage"));
const SSOCallbackPage = lazy(() => import("../pages/SSOCallbackPage"));
const AccountSecurityPage = lazy(() => import("../pages/AccountSecurityPage"));
const GoogleCallbackHandler = lazy(() => import("../components/auth/GoogleCallbackHandler").then((module) => ({ default: module.GoogleCallbackHandler })));
import { PrivateRoutes } from "./PrivateRoutes";
import { Routes as ProtectedRoutes, PublicRoutes } from "./constants";

const RouterContainer = () => {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  useEffect(() => {
    const title = systemRoutes.find((route) => route.path === pathname || (route.path === "/collections" && pathname.startsWith("/collections/")))?.name
      || (pathname === "/login" ? "Sign in" : pathname === "/register" ? "Create account" : pathname === "/forgot-password" || pathname === "/reset-password" ? "Reset your password" : "Tenant Panel");
    document.title = `${t(title)} · AutoTable`;
  }, [pathname, t]);
  return (
    <RouteErrorBoundary resetKey={pathname}>
    <Suspense fallback={<RouteLoading />}>
    <Routes>
      {/* Public Routes */}
      <Route path={PublicRoutes.AcceptInvitation} element={<AcceptProjectInvitationPage />} />
      <Route path={PublicRoutes.SSOCallback} element={<SSOCallbackPage />} />
      <Route path={PublicRoutes.Login} element={<LoginPage />} />
      <Route path={PublicRoutes.ForgotPassword} element={<ForgotPasswordPage />} />
      <Route path={PublicRoutes.ResetPassword} element={<ResetPasswordPage />} />
      <Route path={PublicRoutes.Register} element={<RegisterPage />} />
      <Route
        path={PublicRoutes.GoogleCallback}
        element={<GoogleCallbackHandler />}
      />

      {/* Protected Routes */}
      <Route path="/" element={<PrivateRoutes />}>
        <Route path={ProtectedRoutes.PlanUsage} element={<PlanUsagePage />} />
        <Route path={ProtectedRoutes.TenantSecurity} element={<TenantSecurityPage />} />
        <Route path={ProtectedRoutes.CompanySSO} element={<TenantSSOPage />} />
        <Route path={ProtectedRoutes.AccountSecurity} element={<AccountSecurityPage />} />
        <Route
          index
          element={<Navigate to={ProtectedRoutes.Dashboard} replace />}
        />
        <Route path="/members" element={<ProjectMembersPage />} />
        <Route path="/projects/:projectId/members" element={<ProjectMembersPage />} />
        <Route path={ProtectedRoutes.Dashboard} element={<Dashboard />} />
        <Route
          path={ProtectedRoutes.Home}
          element={<Navigate to={ProtectedRoutes.Dashboard} replace />}
        />

        <Route path="/collections/:collectionId" element={<CollectionWorkspace />} />
        <Route path="/pages/visual-builder" element={<VisualBuilderPage />} />
        <Route path={ProtectedRoutes.Projects} element={<ProjectsPage />} />
        <Route
          path={ProtectedRoutes.Collections}
          element={<CollectionsPage />}
        />
        <Route
          path={ProtectedRoutes.Pages}
          element={<PagesPage />}
        />
        <Route
          path={ProtectedRoutes.ProjectManagement}
          element={<Navigate to={ProtectedRoutes.Collections} replace />}
        />
        <Route path={ProtectedRoutes.Localization} element={<LocalizationPage />} />
        <Route path={ProtectedRoutes.Domains} element={<ProjectDomainsPage />} />
        <Route
          path={ProtectedRoutes.Integrations}
          element={<IntegrationsPage />}
        />
        <Route path={ProtectedRoutes.ExternalAPIs} element={<ExternalAPIsPage />} />
        {/* <Route path={ProtectedRoutes.Users} element={<UsersPage />} /> */}
        <Route path={ProtectedRoutes.Settings} element={<TenantBrandingPage />} />
        {/* <Route path={ProtectedRoutes.Profile} element={<ProfilePage />} /> */}
      </Route>

      {/* 404 Route */}
      <Route path={PublicRoutes.NotFound} element={<NotFoundPage />} />
    </Routes>
    </Suspense>
    </RouteErrorBoundary>
  );
};

export default RouterContainer;
