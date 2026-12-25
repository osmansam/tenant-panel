import React, { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import ExternalAPIsPage from "./ExternalAPIsPage";
import { toast } from "react-toastify";
import {
  FiArrowDownLeft,
  FiArrowUpRight,
  FiCopy,
  FiEye,
  FiEyeOff,
  FiKey,
  FiPlus,
  FiRefreshCw,
  FiShield,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import { GenericButton } from "../components/panelComponents/FormElements/GenericButton";
import {
  Badge,
  EmptyState,
  Input,
  PageActions,
  PageHeader,
  PageShell,
  Section,
  SectionHeader,
  Select,
  WorkspaceDialog,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from "../components/ui";
import { getHttpMethodBadgeTreatment } from "../components/integrations/http-method-badge";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { useUserContext } from "../context/User.context";
import { hasManagementPermission } from "../utils/managementPermissions";
import { cn } from "../utils/cn";
import {
  ContainerModel,
  useContainers,
} from "../utils/api/container";
import {
  ExternalAPICredential,
  ExternalAPIAuthType,
  IntegrationCredential,
  IntegrationPermission,
  IntegrationPermissionKind,
  normalizeExternalAPICredentialPayload,
  externalAPIError,
  isExternalAPICredentialUsable,
  useCreateExternalAPICredential,
  useCreateIntegrationCredential,
  useExternalAPICredentials,
  useIntegrationCredentials,
  useRevokeExternalAPICredential,
  useRevokeIntegrationCredential,
} from "../utils/api/integration";

const permissionKinds: { value: IntegrationPermissionKind; label: string }[] = [
  { value: "dynamicRoute", label: "Dynamic route" },
  { value: "workflow", label: "Workflow" },
  { value: "api", label: "Dynamic API" },
  { value: "pipeline", label: "Pipeline" },
];

const methods = ["GET", "POST", "PATCH", "PUT", "DELETE"];

const dynamicRoutes = [
  { route: "CreateDynamicModelItem", method: "POST" },
  { route: "CreateMultipleDynamicModelItem", method: "POST" },
  { route: "GetAllDynamicModelItems", method: "GET" },
  { route: "GetAllDynamicModelItemsWithPagination", method: "GET" },
  { route: "GetDynamicModelItem", method: "GET" },
  { route: "UpdateDynamicModelItem", method: "PATCH" },
  { route: "UpdateMultipleDynamicModelItem", method: "PATCH" },
  { route: "DeleteDynamicModelItem", method: "DELETE" },
  { route: "DeleteMultipleDynamicModelItem", method: "DELETE" },
  { route: "HandleSearchDynamicModelItem", method: "GET" },
  { route: "HandleFilterDynamicModelItem", method: "GET" },
  { route: "ExportDynamicModelItems", method: "POST" },
  { route: "GetItemsForSelection", method: "GET" },
  { route: "TestPipeline", method: "GET" },
];

const emptyPermission = (): IntegrationPermission => ({
  kind: "workflow",
  schemaName: "",
  name: "",
  method: "POST",
});

function defaultExpiration() {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toApiDate(localDateTime: string) {
  return new Date(localDateTime).toISOString();
}

function formatDate(value?: string | null) {
  if (!value || value === "0001-01-01T00:00:00Z") return "-";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getCredentialStatus(credential: IntegrationCredential) {
  if (credential.revokedAt) {
    return { label: "Revoked", variant: "danger" as const };
  }
  if (new Date(credential.expiresAt).getTime() <= Date.now()) {
    return { label: "Expired", variant: "warning" as const };
  }
  return { label: "Active", variant: "success" as const };
}

function getExternalCredentialStatus(credential: ExternalAPICredential) {
  if (credential.revokedAt) {
    return { label: "Revoked", variant: "danger" as const };
  }
  if (
    !isExternalAPICredentialUsable(credential)
  ) {
    return { label: "Expired", variant: "warning" as const };
  }
  return { label: "Active", variant: "success" as const };
}

function getPermissionName(permission: IntegrationPermission) {
  return permission.kind === "dynamicRoute"
    ? permission.route || ""
    : permission.name || "";
}

function optionsForKind(
  kind: IntegrationPermissionKind,
  schemaName: string,
  containers: ContainerModel[]
) {
  const container = containers.find((item) => item.schemaName === schemaName);
  if (!container) return [];

  if (kind === "workflow") {
    return (container.workflows || []).map((item) => item.name);
  }
  if (kind === "api") {
    return (container.dynamicApis || []).map((item) => item.name);
  }
  if (kind === "pipeline") {
    return (container.pipelines || []).map((item) => item.name);
  }
  return dynamicRoutes.map((item) => item.route);
}

const IntegrationsContent: React.FC<{ currentProject: { name: string } }> = ({
  currentProject,
}) => {
  const containers = useContainers(true);
  const { data: credentials = [], isLoading, error: inboundError, refetch } =
    useIntegrationCredentials(true);
  const {
    data: externalCredentials = [],
    isLoading: externalCredentialsLoading,
    error: outboundError,
    refetch: refetchExternalCredentials,
  } = useExternalAPICredentials(true);
  const createCredential = useCreateIntegrationCredential();
  const revokeCredential = useRevokeIntegrationCredential();
  const createExternalCredential = useCreateExternalAPICredential();
  const revokeExternalCredential = useRevokeExternalAPICredential();

  const [credentialView, setCredentialView] = useState("all");
  const [credentialSearch, setCredentialSearch] = useState("");
  const [credentialStatus, setCredentialStatus] = useState("all");
  const clearCredentialFilters = () => { setCredentialSearch(""); setCredentialStatus("all"); };
  const matchesCredential = (text: string, status: string) => text.toLocaleLowerCase().includes(credentialSearch.trim().toLocaleLowerCase()) && (credentialStatus === "all" || status.toLocaleLowerCase() === credentialStatus);
  const visibleExternal = externalCredentials.filter(credential => matchesCredential([credential.name, credential.id, ...credential.allowedDomains].join(" "), getExternalCredentialStatus(credential).label));
  const visibleInbound = credentials.filter(credential => matchesCredential([credential.name, credential.id, ...(credential.permissions || []).flatMap(permission => [permission.kind, permission.schemaName, permission.method, permission.name, permission.route])].join(" "), getCredentialStatus(credential).label));
  const matchedCount = (credentialView !== "inbound" ? visibleExternal.length : 0) + (credentialView !== "outbound" ? visibleInbound.length : 0);
  const searching = Boolean(credentialSearch || credentialStatus !== "all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isExternalCreateOpen, setIsExternalCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [expiresAt, setExpiresAt] = useState(defaultExpiration());
  const [permissions, setPermissions] = useState<IntegrationPermission[]>([
    emptyPermission(),
  ]);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [externalName, setExternalName] = useState("");
  const [externalAuthType, setExternalAuthType] =
    useState<ExternalAPIAuthType>("bearer");
  const [externalHeaderName, setExternalHeaderName] = useState("");
  const [externalSecret, setExternalSecret] = useState("");
  const [externalAllowedDomains, setExternalAllowedDomains] = useState("");
  const [externalExpiresAt, setExternalExpiresAt] = useState("");
  const [showExternalSecret, setShowExternalSecret] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<{
    type: "integration" | "external";
    id: string;
    name: string;
  } | null>(null);

  const schemaNames = useMemo(
    () => containers.map((container) => container.schemaName).filter(Boolean),
    [containers]
  );
  const resetForm = () => {
    setName("");
    setExpiresAt(defaultExpiration());
    setPermissions([emptyPermission()]);
  };

  const resetExternalForm = () => {
    setExternalName("");
    setExternalAuthType("bearer");
    setExternalHeaderName("");
    setExternalSecret("");
    setExternalAllowedDomains("");
    setExternalExpiresAt("");
    setShowExternalSecret(false);
  };

  const updatePermission = (
    index: number,
    patch: Partial<IntegrationPermission>
  ) => {
    setPermissions((current) =>
      current.map((permission, permissionIndex) => {
        if (permissionIndex !== index) return permission;
        const next = { ...permission, ...patch };

        if (patch.kind) {
          next.route = patch.kind === "dynamicRoute" ? "" : undefined;
          next.name = patch.kind === "dynamicRoute" ? undefined : "";
          next.method = patch.kind === "dynamicRoute" ? "GET" : "POST";
        }

        if (patch.schemaName !== undefined) {
          next.route = next.kind === "dynamicRoute" ? "" : undefined;
          next.name = next.kind === "dynamicRoute" ? undefined : "";
        }

        if (next.kind === "dynamicRoute" && patch.route) {
          const route = dynamicRoutes.find((item) => item.route === patch.route);
          if (route) next.method = route.method;
        }

        return next;
      })
    );
  };

  const addPermission = () => {
    setPermissions((current) => [...current, emptyPermission()]);
  };

  const removePermission = (index: number) => {
    setPermissions((current) =>
      current.length === 1
        ? current
        : current.filter((_, permissionIndex) => permissionIndex !== index)
    );
  };

  const submitCreate = async () => {
    const normalized = permissions.map((permission) => ({
      kind: permission.kind,
      schemaName: permission.schemaName.trim(),
      method: permission.method,
      ...(permission.kind === "dynamicRoute"
        ? { route: permission.route?.trim() || "" }
        : { name: permission.name?.trim() || "" }),
    }));

    if (!name.trim()) {
      toast.error("Credential name is required");
      return;
    }
    if (
      normalized.some(
        (permission) =>
          !permission.schemaName ||
          !permission.method ||
          (permission.kind === "dynamicRoute"
            ? !(permission as IntegrationPermission).route
            : !(permission as IntegrationPermission).name)
      )
    ) {
      toast.error("Complete every permission row");
      return;
    }

    try {
      const result = await createCredential.mutateAsync({
        name: name.trim(),
        expiresAt: toApiDate(expiresAt),
        permissions: normalized,
      });
      setCreatedToken(result.token);
      resetForm();
      setIsCreateOpen(false);
    } catch {
      // Toast handled by mutation.
    }
  };

  const submitExternalCreate = async () => {
    const payload = normalizeExternalAPICredentialPayload({
      name: externalName,
      authType: externalAuthType,
      headerName: externalHeaderName,
      secret: externalSecret,
      allowedDomains: externalAllowedDomains,
      expiresAt: externalExpiresAt,
    });

    if (!payload.name) {
      toast.error("Credential name is required");
      return;
    }
    if (!payload.secret) {
      toast.error("External API token is required");
      return;
    }
    if (payload.authType === "header" && !payload.headerName) {
      toast.error("Header name is required for custom header auth");
      return;
    }
    if (payload.allowedDomains.length === 0) {
      toast.error("Allowed domain is required");
      return;
    }

    try {
      await createExternalCredential.mutateAsync(payload);
      resetExternalForm();
      setIsExternalCreateOpen(false);
    } catch {
      // Toast handled by mutation.
    }
  };

  const copyToken = async () => {
    if (!createdToken) return;
    await navigator.clipboard.writeText(createdToken);
    toast.success("Token copied");
  };

  const revoke = (credential: IntegrationCredential) => {
    if (credential.revokedAt) return;
    setRevokeTarget({
      type: "integration",
      id: credential.id,
      name: credential.name,
    });
  };

  const revokeExternal = (credential: ExternalAPICredential) => {
    if (credential.revokedAt || credential.scope === "tenant") return;
    setRevokeTarget({
      type: "external",
      id: credential.id,
      name: credential.name,
    });
  };

  const handleConfirmRevoke = () => {
    if (!revokeTarget) return;
    if (revokeTarget.type === "external") {
      revokeExternalCredential.mutate(revokeTarget.id);
    } else {
      revokeCredential.mutate(revokeTarget.id);
    }
    setRevokeTarget(null);
  };

  const copyCredentialId = async (credentialId: string) => {
    await navigator.clipboard.writeText(credentialId);
    toast.success("Credential id copied");
  };

  return (
    <PageShell width="wide">
      <PageHeader
        title="Integrations"
        description={currentProject.name}
        context={<Badge variant="info">
          <FiShield className="mr-1 h-3 w-3" aria-hidden="true" />Project credentials</Badge>}
        actions={
          <PageActions aria-label="Integration actions">
            <button
              type="button"
              onClick={() => {
                refetch();
                refetchExternalCredentials();
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-ui-sm border border-ui-border bg-ui-surface text-ui-muted hover:bg-ui-surface-subtle hover:text-ui-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-focus"
              aria-label="Refresh credentials"
              title="Refresh credentials"
            >
              <FiRefreshCw className="h-3.5 w-3.5" />
            </button>
            <GenericButton
              onClick={() => setIsExternalCreateOpen(true)}
              variant="secondary"
              size="sm"
              iconLeft={<FiPlus className="h-3.5 w-3.5" />}
            >
              New external API credential
            </GenericButton>
            <GenericButton
              onClick={() => setIsCreateOpen(true)}
              variant="primary"
              size="sm"
              iconLeft={<FiPlus className="h-3.5 w-3.5" />}
            >
              New credential
            </GenericButton>
          </PageActions>
        }
      />

      <div className="space-y-6">
        {createdToken && (
          <section className="rounded-ui-xl border border-[hsl(var(--ui-warning)/0.2)] bg-[hsl(var(--ui-warning-subtle))] p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[hsl(var(--ui-warning))]">
                  New token
                </div>
                <div className="mt-2 flex items-center gap-2 rounded-ui-md border border-[hsl(var(--ui-warning)/0.2)] bg-ui-surface px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-xs text-ui-foreground">
                    {createdToken}
                  </code>
                  <button
                    type="button"
                    onClick={copyToken}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-ui-sm text-ui-muted hover:bg-ui-surface-subtle"
                    title="Copy token"
                  >
                    <FiCopy className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedToken(null)}
                className="inline-flex size-8 items-center justify-center rounded-full text-[hsl(var(--ui-warning))] transition-colors hover:bg-[hsl(var(--ui-warning)/0.1)]"
                title="Dismiss"
              >
                <FiX className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        <WorkspaceDialog
          open={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title="Create integration credential"
          description="The token is shown once after creation."
        >
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Name
                </span>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="mt-1 ui-control w-full"
                  placeholder="Retailer backend"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Expires at
                </span>
                <Input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(event) => setExpiresAt(event.target.value)}
                  className="mt-1 ui-control w-full"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ui-muted">
                  Permissions
                </h3>
                <button
                  type="button"
                  onClick={addPermission}
                  className="inline-flex items-center gap-2 rounded-ui-sm border border-ui-border px-3 py-2 text-xs font-medium text-ui-foreground hover:bg-ui-surface-subtle"
                >
                  <FiPlus className="h-3.5 w-3.5" />
                  Add permission
                </button>
              </div>

              {permissions.map((permission, index) => {
                const availableNames = optionsForKind(
                  permission.kind,
                  permission.schemaName,
                  containers
                );
                return (
                  <div
                    key={index}
                    className="grid gap-3 rounded-ui-md border border-ui-border bg-ui-surface-subtle p-3 md:grid-cols-[1.1fr_1fr_1.4fr_.7fr_auto]"
                  >
                    <Select
                      value={permission.kind}
                      onChange={(event) =>
                        updatePermission(index, {
                          kind: event.target.value as IntegrationPermissionKind,
                        })
                      }
                      className="ui-control bg-ui-surface"
                    >
                      {permissionKinds.map((kind) => (
                        <option key={kind.value} value={kind.value}>
                          {kind.label}
                        </option>
                      ))}
                    </Select>

                    <Select
                      value={permission.schemaName}
                      onChange={(event) =>
                        updatePermission(index, {
                          schemaName: event.target.value,
                        })
                      }
                      className="ui-control bg-ui-surface"
                    >
                      <option value="">Schema</option>
                      {schemaNames.map((schemaName) => (
                        <option key={schemaName} value={schemaName}>
                          {schemaName}
                        </option>
                      ))}
                    </Select>

                    {permission.kind === "dynamicRoute" ? (
                      <Select
                        value={permission.route || ""}
                        onChange={(event) =>
                          updatePermission(index, {
                            route: event.target.value,
                          })
                        }
                        className="ui-control bg-ui-surface"
                      >
                        <option value="">Route</option>
                        {availableNames.map((routeName) => (
                          <option key={routeName} value={routeName}>
                            {routeName}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        value={permission.name || ""}
                        onChange={(event) =>
                          updatePermission(index, {
                            name: event.target.value,
                          })
                        }
                        list={`permission-options-${index}`}
                        className="ui-control bg-ui-surface"
                        placeholder={`${permission.kind} name`}
                      />
                    )}
                    {permission.kind !== "dynamicRoute" && (
                      <datalist id={`permission-options-${index}`}>
                        {availableNames.map((nameOption) => (
                          <option key={nameOption} value={nameOption} />
                        ))}
                      </datalist>
                    )}

                    <Select
                      value={permission.method}
                      onChange={(event) =>
                        updatePermission(index, {
                          method: event.target.value,
                        })
                      }
                      className="ui-control bg-ui-surface"
                    >
                      {methods.map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </Select>

                    <button
                      type="button"
                      onClick={() => removePermission(index)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-ui-sm text-ui-muted hover:bg-ui-surface hover:text-ui-danger"
                      title="Remove permission"
                    >
                      <FiTrash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-ui-border pt-4">
              <GenericButton
                onClick={() => setIsCreateOpen(false)}
                variant="secondary"
                size="md"
              >
                Cancel
              </GenericButton>
              <GenericButton
                onClick={submitCreate}
                variant="primary"
                size="md"
                disabled={createCredential.isPending}
                iconLeft={<FiKey className="h-4 w-4" />}
              >
                Create credential
              </GenericButton>
            </div>
          </div>
        </WorkspaceDialog>

        <WorkspaceDialog
          open={isExternalCreateOpen}
          onClose={() => setIsExternalCreateOpen(false)}
          title="Create external API credential"
          description="Paste a token from another backend. Saved tokens are encrypted and never shown again."
        >
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Name
                </span>
                <Input
                  value={externalName}
                  onChange={(event) => setExternalName(event.target.value)}
                  className="mt-1 ui-control w-full"
                  placeholder="Davinci Staging"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Auth type
                </span>
                <Select
                  value={externalAuthType}
                  onChange={(event) =>
                    setExternalAuthType(event.target.value as ExternalAPIAuthType)
                  }
                  className="mt-1 ui-control w-full bg-ui-surface"
                >
                  <option value="bearer">Bearer token</option>
                  <option value="header">Custom header</option>
                </Select>
              </label>

              {externalAuthType === "header" && (
                <label className="block">
                  <span className="text-xs font-medium text-ui-foreground">
                    Header name
                  </span>
                  <Input
                    value={externalHeaderName}
                    onChange={(event) =>
                      setExternalHeaderName(event.target.value)
                    }
                    className="mt-1 ui-control w-full"
                    placeholder="X-API-Key"
                  />
                </label>
              )}

              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Allowed domain
                </span>
                <Input
                  value={externalAllowedDomains}
                  onChange={(event) =>
                    setExternalAllowedDomains(event.target.value)
                  }
                  className="mt-1 ui-control w-full"
                  placeholder="api-staging.davinciboardgame.com"
                />
              </label>

              <div className="block md:col-span-2">
                <label htmlFor="external-api-token" className="text-xs font-medium text-ui-foreground">
                  External API token
                </label>
                <div className="relative mt-1">
                  <Input
                    id="external-api-token"
                    type={showExternalSecret ? "text" : "password"}
                    value={externalSecret}
                    onChange={(event) => setExternalSecret(event.target.value)}
                    className="ui-control w-full pr-10"
                    placeholder="Token from Davinci or another backend"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    aria-label={showExternalSecret ? "Hide external API token" : "Show external API token"}
                    onClick={() => setShowExternalSecret((visible) => !visible)}
                    className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center text-ui-muted hover:text-ui-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ui-focus"
                  >
                    {showExternalSecret ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-ui-foreground">
                  Expires at
                </span>
                <Input
                  type="datetime-local"
                  value={externalExpiresAt}
                  onChange={(event) =>
                    setExternalExpiresAt(event.target.value)
                  }
                  className="mt-1 ui-control w-full"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-ui-border pt-4">
              <GenericButton
                onClick={() => setIsExternalCreateOpen(false)}
                variant="secondary"
                size="md"
              >
                Cancel
              </GenericButton>
              <GenericButton
                onClick={submitExternalCreate}
                variant="primary"
                size="md"
                disabled={createExternalCredential.isPending}
                iconLeft={<FiKey className="h-4 w-4" />}
              >
                Create external credential
              </GenericButton>
            </div>
          </div>
        </WorkspaceDialog>

        <Tabs value={credentialView} onValueChange={setCredentialView}>
          <TabsList className="ui-tabs-line" aria-label="Credential direction">
            <TabsTrigger value="all">All credentials</TabsTrigger>
            <TabsTrigger value="outbound">Outbound services <span className="ml-1 text-xs text-ui-muted">{externalCredentialsLoading ? "—" : externalCredentials.length}</span>
            </TabsTrigger>
            <TabsTrigger value="inbound">Inbound access <span className="ml-1 text-xs text-ui-muted">{isLoading ? "—" : credentials.length}</span>
            </TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap items-center gap-3 py-4">
            <Input type="search" aria-label="Search credentials" placeholder="Find by name, ID, domain or permission…" className="min-w-0 flex-1" value={credentialSearch} onChange={event => setCredentialSearch(event.target.value)} />
            <Select searchable={false} className="w-full sm:w-44" aria-label="Credential status" value={credentialStatus} onChange={event => setCredentialStatus(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="revoked">Revoked</option>
            </Select>
          </div>
          {searching && matchedCount === 0 && !isLoading && !externalCredentialsLoading && !inboundError && !outboundError && <EmptyState title="No matching credentials" description="Try another search or clear the filters to see your credentials." action={<GenericButton variant="outline" onClick={clearCredentialFilters}>Clear filters</GenericButton>} />}
          <TabsContent value={credentialView} className="space-y-6 py-0">
            {credentialView !== "inbound" && (!searching || visibleExternal.length > 0 || externalCredentialsLoading || outboundError) && (
              <Section surface="outlined" className="p-4 sm:p-5">
                <SectionHeader
                  title={
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-6 items-center justify-center rounded-full bg-[hsl(var(--ui-info-subtle))] text-[hsl(var(--ui-info))]">
                        <FiArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-ui-foreground">External API credentials</span>
                      <span className="inline-flex items-center rounded-full bg-[hsl(var(--ui-info-subtle))] px-2 py-0.5 text-[11px] font-medium text-[hsl(var(--ui-info))]">
                        Outbound
                      </span>
                    </div>
                  }
                  description="Tokens from other backends used by workflow call_api steps to make outbound requests."
                />

                {externalCredentialsLoading ? (
                  <div className="p-8 text-sm text-ui-muted">Loading...</div>
                ) : outboundError ? (
                  <EmptyState role="alert" title="External API credentials could not be loaded" description={externalAPIError(outboundError, "Check your connection and try again.")} action={<GenericButton variant="outline" onClick={() => void refetchExternalCredentials()}>Try again</GenericButton>} />
                ) : externalCredentials.length === 0 ? (
                  <EmptyState title="No external API credentials yet" description="Add a credential when a workflow needs to call another backend." />
                ) : (
                  <div className="divide-y divide-ui-border">
                    {visibleExternal.map((credential) => {
                      const status = getExternalCredentialStatus(credential);
                      return (
                        <div key={credential.id} className="px-4 py-3 sm:px-5 sm:py-3.5 transition-colors hover:bg-ui-surface-subtle/40">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-ui-foreground">
                                {credential.name}
                              </h3>
                              <Badge variant={status.variant}>{status.label}</Badge>
                              <Badge variant="info">{credential.scope === "tenant" ? "Tenant shared" : "Project only"}</Badge>
                              <Badge variant="neutral">
                                {credential.authType === "header"
                                  ? credential.headerName
                                  : "Authorization: Bearer"}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {credential.scope !== "tenant" && <button
                                type="button"
                                onClick={() => revokeExternal(credential)}
                                disabled={!!credential.revokedAt}
                                className="inline-flex h-7 items-center gap-1.5 rounded-ui-sm border border-ui-border bg-ui-surface px-2.5 text-xs font-medium text-ui-muted transition-colors hover:border-ui-danger/40 hover:bg-ui-danger-subtle/60 hover:text-ui-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-danger disabled:cursor-not-allowed disabled:opacity-40"
                                title="Revoke external API credential"
                                aria-label={`Revoke ${credential.name}`}
                              >
                                <FiTrash2 className="h-3.5 w-3.5" />
                                <span>Revoke</span>
                              </button>}
                            </div>
                          </div>

                          {credential.scope === "tenant" && <p className="mt-2 text-xs text-ui-muted">Tenant administrators manage shared access in External APIs.</p>}
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ui-muted">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium text-ui-muted select-none">
                                Credential ID
                              </span>
                              <code className="break-all rounded-ui-sm border border-ui-border bg-ui-surface-subtle px-2 py-0.5 font-mono text-[11px] text-ui-foreground">
                                {credential.id}
                              </code>
                              <button
                                type="button"
                                onClick={() => copyCredentialId(credential.id)}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-ui-sm text-ui-muted hover:bg-ui-surface hover:text-ui-foreground transition-colors"
                                title="Copy credential id"
                              >
                                <FiCopy className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <span>
                              Domains <span className="font-medium text-ui-foreground">{credential.allowedDomains.join(", ")}</span>
                            </span>
                            <span>
                              Expires <span className="font-medium text-ui-foreground">{formatDate(credential.expiresAt)}</span>
                            </span>
                            {credential.lastUsedAt && (
                              <span>
                                Last used <span className="font-medium text-ui-foreground">{formatDate(credential.lastUsedAt)}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>
            )}

            {credentialView !== "outbound" && (!searching || visibleInbound.length > 0 || isLoading || inboundError) && (
              <Section surface="outlined" className="p-4 sm:p-5">
                <SectionHeader
                  title={
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-6 items-center justify-center rounded-full bg-[hsl(var(--ui-neutral-subtle))] text-ui-muted">
                        <FiArrowDownLeft className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-ui-foreground">Integration credentials</span>
                      <span className="inline-flex items-center rounded-full bg-[hsl(var(--ui-neutral-subtle))] px-2 py-0.5 text-[11px] font-medium text-ui-muted">
                        Inbound
                      </span>
                    </div>
                  }
                  description="Tokens generated by this app for external systems calling your project."
                />

                {isLoading ? (
                  <div className="p-8 text-sm text-ui-muted">Loading...</div>
                ) : inboundError ? (
                  <EmptyState role="alert" title="Integration credentials could not be loaded" description={externalAPIError(inboundError, "Check your connection and try again.")} action={<GenericButton variant="outline" onClick={() => void refetch()}>Try again</GenericButton>} />
                ) : credentials.length === 0 ? (
                  <EmptyState title="No integration credentials yet" description="Create a scoped credential for systems that call this project." />
                ) : (
                  <div className="divide-y divide-ui-border">
                    {visibleInbound.map((credential) => {
                      const status = getCredentialStatus(credential);
                      return (
                        <div key={credential.id} className="px-4 py-3 sm:px-5 sm:py-3.5 transition-colors hover:bg-ui-surface-subtle/40">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold text-ui-foreground">
                                {credential.name}
                              </h3>
                              <Badge variant={status.variant}>{status.label}</Badge>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => revoke(credential)}
                                disabled={!!credential.revokedAt}
                                className="inline-flex h-7 items-center gap-1.5 rounded-ui-sm border border-ui-border bg-ui-surface px-2.5 text-xs font-medium text-ui-muted transition-colors hover:border-ui-danger/40 hover:bg-ui-danger-subtle/60 hover:text-ui-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-danger disabled:cursor-not-allowed disabled:opacity-40"
                                title="Revoke credential"
                                aria-label={`Revoke ${credential.name}`}
                              >
                                <FiTrash2 className="h-3.5 w-3.5" />
                                <span>Revoke</span>
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ui-muted">
                            <span>Expires <span className="font-medium text-ui-foreground">{formatDate(credential.expiresAt)}</span>
                            </span>
                            {credential.lastUsedAt && (
                              <span>Last used <span className="font-medium text-ui-foreground">{formatDate(credential.lastUsedAt)}</span>
                              </span>
                            )}
                          </div>

                          {credential.permissions && credential.permissions.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              {credential.permissions.map((permission, index) => {
                                const methodBadge = getHttpMethodBadgeTreatment(
                                  permission.method,
                                );
                                return (
                                  <div
                                    key={`${credential.id}-${index}`}
                                    className="inline-flex items-center gap-2 rounded-ui-sm border border-ui-border bg-ui-surface px-2.5 py-1 text-xs"
                                  >
                                    <Badge
                                      variant={methodBadge.variant}
                                      className={cn(
                                        methodBadge.className,
                                        "px-1.5 py-0.5 text-[10px]",
                                      )}
                                    >
                                      {permission.method}
                                    </Badge>
                                    <span className="font-mono text-[11px] text-ui-muted">
                                      <span className="text-ui-foreground font-medium">{permission.schemaName}</span>
                                      <span className="mx-1.5 text-ui-muted/40">/</span>
                                      <span className="text-ui-muted">{permission.kind}</span>
                                      <span className="mx-1.5 text-ui-muted/40">/</span>
                                      <span className="text-ui-foreground font-semibold">{getPermissionName(permission)}</span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>
            )}

          </TabsContent>
        </Tabs>
        <WorkspaceDialog
          open={Boolean(revokeTarget)}
          onClose={() => setRevokeTarget(null)}
          title={`Revoke ${revokeTarget?.type === "external" ? "external API credential" : "credential"}`}
          description={
            revokeTarget
              ? `Are you sure you want to revoke "${revokeTarget.name}"? Applications and workflows using this token will immediately lose access. This action cannot be undone.`
              : undefined
          }
        >
          <div className="flex justify-end gap-2 border-t border-ui-border pt-4">
            <GenericButton
              onClick={() => setRevokeTarget(null)}
              variant="secondary"
              size="md"
            >
              Cancel
            </GenericButton>
            <GenericButton
              onClick={handleConfirmRevoke}
              variant="danger"
              size="md"
              disabled={
                revokeCredential.isPending || revokeExternalCredential.isPending
              }
              iconLeft={<FiTrash2 className="h-4 w-4" />}
            >
              Revoke credential
            </GenericButton>
          </div>
        </WorkspaceDialog>
      </div>
    </PageShell>
  );
};

const IntegrationsPage: React.FC = () => {
  const { currentProject, isInProject } = useCurrentProject();
  const { user } = useUserContext();

  if (!isInProject && !currentProject && user?.roleScope !== "project" && !user?.projectId) {
    return <ExternalAPIsPage />;
  }

  if (
    !isInProject ||
    !currentProject ||
    !hasManagementPermission(user?.roles, "project.integrations.read")
  ) {
    return <Navigate to="/projects" replace />;
  }

  return <IntegrationsContent key={`${user?.tenantId}/${user?.projectId}/${user?.email}/${JSON.stringify(user?.roles)}`} currentProject={currentProject} />;
};

export default IntegrationsPage;
