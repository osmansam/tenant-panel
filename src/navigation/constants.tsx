// Navigation constants for tenant panel application

// Public routes (accessible without authentication)
export enum PublicRoutes {
  NotFound = "*",
  Login = "/login",
  AcceptInvitation = "/invitations/accept",
  Register = "/register",
  ForgotPassword = "/forgot-password",
  ResetPassword = "/reset-password",
  SSOCallback = "/auth/sso/callback",
  GoogleCallback = "/auth/google/callback",
}

// Protected routes (require authentication)
export enum Routes {
  Home = "/",
  Dashboard = "/dashboard",
  Projects = "/projects",
  ProjectManagement = "/project-management",
  Collections = "/collections",
  Pages = "/pages",
  VisualComponents = "/pages/visual-builder",
  Localization = "/localization",
  Domains = "/domains",
  Integrations = "/integrations",
  ExternalAPIs = "/external-apis",
  Settings = "/settings",
  Users = "/users",
  Profile = "/profile",
  TenantSecurity = "/settings/security",
  PlanUsage = "/settings/plan",
  CompanySSO = "/settings/sso",
  AccountSecurity = "/account/security",
}

// Route metadata for navigation and sidebar
export interface RouteConfig {
  name: string;
  path: string;
  isOnSidebar: boolean;
  icon?: string;
  requiredRoles?: string[];
  element?: () => JSX.Element;
  children?: RouteConfig[];
}

// Static/system routes configuration
export const systemRoutes: RouteConfig[] = [
 { name: "Plan & usage", path: Routes.PlanUsage, isOnSidebar: true, icon: "MdBarChart", requiredRoles: ["tenant_owner", "tenant_admin", "tenant_billing", "tenant_auditor"] },
 { name: "Workspace security", path: Routes.TenantSecurity, isOnSidebar: true, icon: "MdLock", requiredRoles: ["tenant_owner", "tenant_admin"] },
 { name: "Company SSO", path: Routes.CompanySSO, isOnSidebar: true, icon: "MdLock", requiredRoles: ["tenant_owner", "tenant_admin"] },
  { name: "Account security", path: Routes.AccountSecurity, isOnSidebar: true, icon: "MdLock" },
  {
    name: "Dashboard",
    path: Routes.Dashboard,
    isOnSidebar: true,
    icon: "MdSpaceDashboard",
  },
  {
    name: "Projects",
    path: Routes.Projects,
    isOnSidebar: true,
    icon: "MdFolder",
  },
  {name: "Members", path: "/members", isOnSidebar: true, icon: "MdGroup", requiredRoles: ["project_admin"]},
  {
    name: "Collections",
    path: Routes.Collections,
    isOnSidebar: true,
    icon: "MdInventory2",
    requiredRoles: [
      "project_admin",
      "project_developer",
      "project_editor",
      "project_viewer",
      "project_support",
    ],
  },
  {
    name: "Pages",
    path: Routes.Pages,
    isOnSidebar: true,
    icon: "MdDescription",
    requiredRoles: [
      "project_admin",
      "project_developer",
      "project_editor",
      "project_viewer",
      "project_support",
    ],
  },
  {
    name: "Visual components",
    path: Routes.VisualComponents,
    isOnSidebar: true,
    icon: "MdWidgets",
    requiredRoles: ["project_admin", "project_developer", "project_editor"],
  },
  {
    name: "Localization",
    path: Routes.Localization,
    isOnSidebar: true,
    icon: "MdTranslate",
    requiredRoles: [
      "project_admin",
      "project_developer",
      "project_editor",
      "project_viewer",
      "project_support",
    ],
  },
  {
    name: "Integrations",
    path: Routes.Integrations,
    isOnSidebar: true,
    icon: "MdVpnKey",
    requiredRoles: ["project_admin", "project_developer", "tenant_owner", "tenant_admin"],
  },
  { name: "Domains", path: Routes.Domains, isOnSidebar: true, icon: "MdLink", requiredRoles: ["project_admin", "project_developer", "project_editor", "project_viewer", "project_support"] },
  {
    name: "External APIs",
    path: Routes.ExternalAPIs,
    isOnSidebar: false,
    icon: "MdVpnKey",
    requiredRoles: ["tenant_owner", "tenant_admin"],
  },
  {
    name: "Users",
    path: Routes.Users,
    isOnSidebar: false,
    icon: "MdGroup",
    requiredRoles: ["tenant_owner", "tenant_admin"],
  },
  {
    name: "Settings",
    path: Routes.Settings,
    isOnSidebar: true,
    icon: "MdSettings",
  },
  {
    name: "Profile",
    path: Routes.Profile,
    isOnSidebar: false,
    icon: "MdPerson",
  },
];

// This will be replaced/extended with dynamic routes from backend
export const allRoutes = systemRoutes;

export const NO_IMAGE_URL =
  "https://res.cloudinary.com/dvbg/image/upload/ar_4:4,c_crop/c_fit,h_100/davinci/no-image_pyet1d.jpg";
