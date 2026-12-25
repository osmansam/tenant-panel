import React, { useMemo } from "react";
import { getRoleLabel } from "../utils/roleLabels";
import { useTranslation } from "react-i18next";
import {
  FiArrowRight,
  FiCheckCircle,
  FiDatabase,
  FiFileText,
  FiFolder,
  FiGlobe,
  FiKey,
  FiSettings,
} from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { GenericButton } from "../components/panelComponents/FormElements/GenericButton";
import {
  Badge,
  EmptyState,
  PageActions,
  PageHeader,
  PageShell,
  Section,
  SectionHeader,
  ResourceLoading,
} from "../components/ui";
import { useUserContext } from "../context/User.context";
import { useCurrentProject } from "../hooks/useCurrentProject";
import useTenant from "../hooks/useTenant";
import { useTenantLogout } from "../utils/api/auth";
import { useContainersQuery } from "../utils/api/container";
import { useIntegrationCredentials } from "../utils/api/integration";
import { useGetTenantPagesQuery } from "../utils/api/page";
import { hasManagementPermission } from "../utils/managementPermissions";
import { useProjectsQuery } from "../utils/api/project";

const Dashboard: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUserContext();
  const { currentTenant, allTenants, hasMultipleTenants, switchTenant } = useTenant();
  const { currentProject, isInProject } = useCurrentProject();
  const { tenantLogout } = useTenantLogout();

  const canReadProject = hasManagementPermission(user?.roles, "project.config.read");
  const canViewIntegrations = hasManagementPermission(user?.roles, "project.integrations.read");
  const projectsQuery = useProjectsQuery(Boolean(currentTenant) && !isInProject);
  const containersQuery = useContainersQuery(Boolean(isInProject && canReadProject));
  const pagesQuery = useGetTenantPagesQuery(Boolean(isInProject && canReadProject));
  const integrationsQuery = useIntegrationCredentials(Boolean(isInProject && canViewIntegrations));
  const projects = projectsQuery.data;
  const containers = containersQuery.data;
  const pages = pagesQuery.data;
  const integrations = integrationsQuery.data || [];
  const workspaceLoading = isInProject ? containersQuery.isLoading || pagesQuery.isLoading : projectsQuery.isLoading;
  const workspaceError = isInProject ? containersQuery.error || pagesQuery.error : projectsQuery.error;
  const retrySummary = () => {
    const queries = isInProject ? [containersQuery, pagesQuery] : [projectsQuery];
    void Promise.allSettled(queries.map((query) => query.refetch()));
  };

  const displayName = user?.name || user?.email;

  // Describe the available workspace context without inventing activity events.
  const recentActivities = useMemo(() => {
    const items = [];

    if (currentProject) {
      items.push({
        id: "current-proj",
        icon: FiFolder,
        title: t("Active project: {{name}}", { name: currentProject.name }),
        description: t("Project is actively selected with {{count}} collections and {{pages}} pages.", {
          count: containers.length,
          pages: pages.length,
        }),
        badge: t("Active"),
        badgeVariant: "success" as const,
        time: t("Current workspace"),
      });
    }

    if (!isInProject && projects.length > 0) {
      const firstProject = projects[0];
      items.push({
        id: "proj-status",
        icon: FiCheckCircle,
        title: t("Project {{name}} ready", { name: firstProject.name }),
        description: t("Slug: {{slug}} · Status: {{status}}", {
          slug: firstProject.slug,
          status: firstProject.isActive ? t("Active") : t("Inactive"),
        }),
        badge: firstProject.isActive ? t("Online") : t("Offline"),
        badgeVariant: (firstProject.isActive ? "info" : "neutral") as "info" | "neutral",
        time: t("Project status"),
      });
    }

    if (isInProject && canViewIntegrations && integrations.length > 0) {
      items.push({
        id: "integrations-status",
        icon: FiKey,
        title: t("API credentials configured"),
        description: t("{{count}} integration credentials configured for this project.", {
          count: integrations.length,
        }),
        badge: t("Configured"),
        badgeVariant: "success" as const,
        time: t("Active"),
      });
    }

    if (isInProject && canReadProject) items.push({
      id: "localization-status",
      icon: FiGlobe,
      title: t("Project localization"),
      description: t("Manage translations and language preferences for this workspace."),
      badge: t("Available"),
      badgeVariant: "neutral" as const,
      time: t("Project tools"),
    });

    return items;
  }, [currentProject, containers.length, pages.length, projects, isInProject, integrations.length, canReadProject, canViewIntegrations, t, user?.roles]);

  // Quick Action items as actionable destinations
  const quickActions = useMemo(() => [
    {
      scope: "tenant",
      label: t("Projects"),
      description: t("View and switch between all tenant projects"),
      path: "/projects",
      icon: FiFolder,
      badge: `${projects.length}`,
    },
    {
      scope: "project",
      label: t("Collections"),
      description: t("Manage data schemas, fields, and API endpoints"),
      path: isInProject ? "/collections" : "/projects",
      icon: FiDatabase,
      badge: isInProject ? `${containers.length}` : undefined,
    },
    {
      scope: "project",
      label: t("Pages"),
      description: t("Design page layouts, components, and navigation"),
      path: isInProject ? "/pages" : "/projects",
      icon: FiFileText,
      badge: isInProject ? `${pages.length}` : undefined,
    },
    {
      scope: "project",
      label: t("Integrations"),
      description: t("Configure API keys, webhooks, and third-party tools"),
      path: isInProject ? "/integrations" : "/projects",
      icon: FiKey,
      badge: isInProject ? `${integrations.length}` : undefined,
    },
    {
      scope: "project",
      label: t("Localization"),
      description: t("Customize languages and project dictionary translations"),
      path: isInProject ? "/localization" : "/projects",
      icon: FiGlobe,
    },
    {
      scope: "both",
      label: t("Settings & Branding"),
      description: t("Manage tenant identity, assets, logos, and theme"),
      path: "/settings",
      icon: FiSettings,
    },
  ].filter((action) => {
    if (!isInProject) return action.scope !== "project" && (action.path !== "/settings" || hasManagementPermission(user?.roles, "tenant.branding.read"));
    if (action.scope === "tenant") return false;
    if (action.path === "/integrations") return canViewIntegrations;
    return canReadProject;
  }), [projects.length, isInProject, containers.length, pages.length, integrations.length, canReadProject, canViewIntegrations, t, user?.roles]);

  const metrics = isInProject ? [
    { label: t("Collections"), value: containersQuery.isLoading || containersQuery.error ? "—" : containers.length, description: t("In current project"), icon: FiDatabase, path: "/collections" },
    { label: t("Pages"), value: pagesQuery.isLoading || pagesQuery.error ? "—" : pages.length, description: t("In current project"), icon: FiFileText, path: "/pages" },
    ...(canViewIntegrations ? [{ label: t("Integrations"), value: integrationsQuery.isLoading || integrationsQuery.error ? "—" : integrations.length, description: t("Configured credentials"), icon: FiKey, path: "/integrations" }] : []),
  ].filter(() => canReadProject) : [
    { label: t("Projects"), value: projectsQuery.isLoading || projectsQuery.error ? "—" : projects.length, description: t("Total projects"), icon: FiFolder, path: "/projects" },
    { label: t("Active projects"), value: projectsQuery.isLoading || projectsQuery.error ? "—" : projects.filter((project) => project.isActive).length, description: t("Available to open"), icon: FiCheckCircle, path: "/projects" },
  ];

  return (
    <PageShell width="wide">
      <PageHeader title={currentProject?.name || currentTenant?.name || t("Dashboard")} description={isInProject ? t("Your project's data, applications and configuration.") : `${t("Welcome")}${displayName ? `, ${displayName}` : ""}. ${t("Choose a project to continue working.")}`} context={<>{currentTenant?.slug && <Badge variant="mono">{currentTenant.slug}</Badge>}{currentProject && <Badge variant="info">{t("Project workspace")}</Badge>}</>} actions={<PageActions aria-label={t("Dashboard actions")}>
        <GenericButton variant="outline" size="sm" iconRight={<FiArrowRight aria-hidden="true" />} onClick={() => { void navigate(isInProject ? "/collections" : "/projects"); }}>{isInProject ? t("Open collections") : t("Open projects")}
        </GenericButton>
      </PageActions>} />
      <div className="my-6 grid grid-cols-2 divide-x divide-ui-border border-y border-ui-border bg-ui-surface sm:grid-flow-col sm:auto-cols-fr">
        {metrics.map(metric => <button type="button" key={metric.label} aria-label={`${metric.label}: ${metric.value}. ${metric.description}`} onClick={() => { void navigate(metric.path); }} className="ui-focus-ring flex items-center gap-4 px-5 py-5 text-left hover:bg-ui-surface-subtle">
          <metric.icon className="hidden size-4 text-ui-muted sm:block" aria-hidden="true" />
          <span>
            <span className="block text-xs font-medium text-ui-muted">{metric.label}</span>
            <span className="mt-1 block text-2xl font-semibold tabular-nums tracking-tight">{metric.value}</span>
          </span>
        </button>)}
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <Section className="pt-0" aria-labelledby="resource-directory-heading">
            <SectionHeader title={<span id="resource-directory-heading">{isInProject ? t("Project resources") : t("Project directory")}</span>} description={isInProject ? t("Open a collection to inspect its schema, endpoints and automation.") : t("Projects available in this tenant.")} />
            <div className="overflow-hidden rounded-ui-lg border border-ui-border bg-ui-surface">
              {workspaceLoading ? <ResourceLoading label={t("Loading workspace")} /> : workspaceError ? <EmptyState role="alert" title={t("Workspace summary could not be loaded")} description={t("Check your connection and try again.")} action={<GenericButton variant="outline" onClick={retrySummary}>{t("Try again")}</GenericButton>} /> : isInProject ? !canReadProject ? <EmptyState title={t("Project configuration access required")} description={t("Your role does not include access to project resources.")} /> : containers.length ? <div className="divide-y divide-ui-border">{containers.map(container => <button type="button" key={container.id} aria-label={`${t("Open")} ${container.schemaName}`} onClick={() => { void navigate(`/collections/${encodeURIComponent(container.id)}?section=structured`); }} className="ui-focus-ring flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-ui-surface-subtle">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-ui-sm border border-ui-border text-ui-muted">
                  <FiDatabase aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{container.schemaName}</span>
                  <span className="mt-0.5 block text-xs text-ui-muted">{container.fields?.length || 0} {t("fields")} · {container.isAuthContainer ? t("Authentication") : t("Collection")}</span>
                </span>
                <FiArrowRight className="size-4 text-ui-muted" aria-hidden="true" />
              </button>)}</div> : <EmptyState title={t("No collections yet")} description={t("Create a schema to start building your project data model.")} action={<GenericButton onClick={() => { void navigate("/collections"); }}>{t("Open collections")}</GenericButton>} /> : projects.length ? <div className="divide-y divide-ui-border">{projects.map(project => <div key={project.id || project.slug} className="flex items-center gap-3 px-4 py-4">
                <FiFolder className="size-4 shrink-0 text-ui-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{project.name}</span>
                  <span className="mt-0.5 block truncate font-mono text-xs text-ui-muted">{project.slug}</span>
                </span>
                <Badge variant={project.isActive ? "info" : "neutral"}>{project.isActive ? t("Available") : t("Inactive")}</Badge>
              </div>)}</div> : <EmptyState title={t("Your workspace is ready")} description={t("Open Projects to choose a workspace or create your first project.")} action={<GenericButton variant="outline" onClick={() => { void navigate("/projects"); }}>{t("Open projects")}</GenericButton>} />}
            </div>
          </Section>
          <Section aria-labelledby="quick-actions-heading">
            <SectionHeader title={<span id="quick-actions-heading">{t("Quick Actions")}</span>} description={t("Go directly to the tools available to your role.")} />
            <div className="grid gap-x-6 sm:grid-cols-2">{quickActions.map(action => <button type="button" key={action.label} onClick={() => { void navigate(action.path); }} className="ui-focus-ring group flex items-start gap-3 border-b border-ui-border py-4 text-left">
              <action.icon className="mt-1 size-4 shrink-0 text-ui-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="text-sm font-semibold group-hover:text-ui-primary">{action.label}</span>
                <span className="mt-1 block text-xs leading-5 text-ui-muted">{action.description}</span>
              </span>
              <FiArrowRight className="mt-1 size-3.5 shrink-0 text-ui-muted" aria-hidden="true" />
            </button>)}</div>
          </Section>
        </div>
        <aside className="min-w-0 space-y-7">
          <Section className="p-0" aria-labelledby="workspace-status-heading">
            <SectionHeader title={<span id="workspace-status-heading">{t("Workspace overview")}</span>} />
            <div className="space-y-5">{!workspaceLoading && !workspaceError && recentActivities.map(activity => <div key={activity.id} className="flex items-start gap-2.5">
              <activity.icon className="mt-0.5 size-4 shrink-0 text-ui-muted" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium">{activity.title}</p>
                <p className="mt-1 text-xs leading-5 text-ui-muted">{activity.description}</p>
              </div>
            </div>)}</div>
          </Section>
          <Section className="border-t border-ui-border p-0 pt-6" aria-labelledby="account-overview-heading">
            <SectionHeader title={<span id="account-overview-heading">{t("Account Overview")}</span>} />{currentTenant ? <dl className="space-y-4 text-xs">
              <div>
                <dt className="text-ui-muted">{t("Current Tenant")}</dt>
                <dd className="mt-1 font-medium">{currentTenant.name}</dd>
              </div>
              <div>
                <dt className="text-ui-muted">{t("Your Role")}</dt>
                <dd className="mt-1 font-medium">{t(getRoleLabel(user?.role || user?.roles?.[0] || "user"))}</dd>
              </div>
              <div>
                <dt className="text-ui-muted">{t("Account Status")}</dt>
                <dd className="mt-1">
                  <Badge variant="success">{t("Active")}</Badge>
                </dd>
              </div>
            </dl> : <EmptyState title={t("Tenant context is unavailable")} description={t("Sign in again or contact an administrator to restore tenant access.")} action={<GenericButton variant="outline" onClick={() => { void tenantLogout(); }}>{t("Sign in again")}</GenericButton>} />}</Section>
          {hasMultipleTenants() && <Section className="border-t border-ui-border p-0 pt-6" aria-labelledby="tenant-switcher-heading">
            <SectionHeader title={<span id="tenant-switcher-heading">{t("Your Tenants")}</span>} />
            <div className="space-y-2">{allTenants.map(tenant => <button type="button" key={tenant.id} disabled={tenant.id === currentTenant?.id} onClick={() => { void switchTenant(tenant.id); }} className="ui-focus-ring flex w-full items-center justify-between gap-2 rounded-ui-sm border border-ui-border bg-ui-surface p-3 text-left text-xs">
              <span className="truncate">{tenant.name}</span>{tenant.id === currentTenant?.id && <Badge variant="info">{t("Current")}</Badge>}</button>)}</div>
          </Section>}
        </aside>
      </div>
    </PageShell>
  );
};
export default Dashboard;
