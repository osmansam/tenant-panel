import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { IoCheckmark, IoCloseOutline } from "react-icons/io5";
import { CheckSwitch } from "../common/CheckSwitch";
import type { RecordAccessPolicy } from "../utils/api/container";
import {
  useContainer,
  useContainers,
  useUpdateContainer,
} from "../utils/api/container";
import { useRoleItems } from "../utils/api/roleInfo";
import {
  isContainerRouteAvailable,
  normalizeContainerRoutes,
  toggleContainerRouteFlag,
  updateContainerRouteSpec,
} from "../utils/containerRoutes";
import DataTable from "./panelComponents/Tables/DataTable";
import SwitchButton from "./panelComponents/common/SwitchButton";
import type { ColumnType } from "./panelComponents/shared/types";
import { Button } from "./ui";
import { RouteAccessPolicyEditor } from "./route-access/RouteAccessPolicyEditor";
import {
  isRecordAccessRoute,
  normalizeRecordAccessPolicy,
  routeAllowsAssignments,
  summarizeRecordAccessPolicy,
} from "./route-access/recordAccessPolicy";

interface RoutePermissionsProps {
  containerId: string;
  readOnly?: boolean;
}

interface RouteRow {
  routeName: string;
  displayName: string;
  isActive?: boolean;
  isAuthenticated?: boolean;
  isAuthorized?: boolean;
  authorizeRole?: string[];
  method?: string;
  access?: RecordAccessPolicy;
  supportsAccessPolicy: boolean;
}

type RouteBooleanFlag = "isActive" | "isAuthenticated" | "isAuthorized";

const RoutePermissions = ({ containerId, readOnly = false }: RoutePermissionsProps) => {
  const { t } = useTranslation();
  const [requestedEdit, setIsEnableEdit] = useState(false);
  const isEnableEdit = requestedEdit && !readOnly;
  const [policyRouteName, setPolicyRouteName] = useState<string | null>(null);
  const [bulkPolicyRoutes, setBulkPolicyRoutes] = useState<RouteRow[] | null>(null);

  useEffect(() => {
    setBulkPolicyRoutes(null);
  }, [containerId]);

  // Fetch roles and container data
  const { data: roleItems = [] } = useRoleItems();
  const container = useContainer(containerId);
  const containers = useContainers();
  const { updateContainerAsync } = useUpdateContainer();
  const authFields =
    containers.find((candidate) => candidate.isAuthContainer)?.fields ?? [];

  const serverRoutesSignature = JSON.stringify(container?.routes ?? {});
  const serverRoutes = useMemo(
    () => normalizeContainerRoutes(JSON.parse(serverRoutesSignature)),
    [serverRoutesSignature],
  );
  const [editableRoutes, setEditableRoutes] = useState(serverRoutes);
  const editableRoutesRef = useRef(editableRoutes);
  const latestServerRoutesRef = useRef(serverRoutes);
  const pendingRoutesSignatureRef = useRef<string | null>(null);
  const updateSequenceRef = useRef(0);
  const updateQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    latestServerRoutesRef.current = serverRoutes;

    if (
      pendingRoutesSignatureRef.current &&
      pendingRoutesSignatureRef.current !== serverRoutesSignature
    ) {
      return;
    }

    pendingRoutesSignatureRef.current = null;
    editableRoutesRef.current = serverRoutes;
    setEditableRoutes(serverRoutes);
  }, [serverRoutes, serverRoutesSignature]);

  const commitRoutes = useCallback(
    (updatedRoutes: ReturnType<typeof normalizeContainerRoutes>) => {
      if (!container) return;

      editableRoutesRef.current = updatedRoutes;
      setEditableRoutes(updatedRoutes);
      pendingRoutesSignatureRef.current = JSON.stringify(updatedRoutes);

      const sequence = ++updateSequenceRef.current;
      const request = {
        id: containerId,
        payload: {
          ...container,
          routes: updatedRoutes,
        },
      };
      const sendUpdate = () => updateContainerAsync(request);

      updateQueueRef.current = updateQueueRef.current
        .then(sendUpdate, sendUpdate)
        .then(
          () => {
            if (sequence === updateSequenceRef.current) {
              pendingRoutesSignatureRef.current = null;
            }
          },
          () => {
            if (sequence !== updateSequenceRef.current) return;

            pendingRoutesSignatureRef.current = null;
            editableRoutesRef.current = latestServerRoutesRef.current;
            setEditableRoutes(latestServerRoutesRef.current);
          },
        );
    },
    [container, containerId, updateContainerAsync],
  );

  // Convert routes object to array for table display
  const routeRows = useMemo(() => {
    if (!container?.routes) return [];

    const rows: RouteRow[] = [];
    Object.entries(editableRoutes).forEach(
      ([routeName, routeSpec]: [string, any]) => {
        if (!isContainerRouteAvailable(routeName)) return;

        // Convert camelCase to readable format
        const displayName = routeName.replace(/([A-Z])/g, " $1").trim();

        rows.push({
          routeName,
          displayName,
          isActive: routeSpec.isActive,
          isAuthenticated: routeSpec.isAuthenticated,
          isAuthorized: routeSpec.isAuthorized,
          authorizeRole: routeSpec.authorizeRole,
          method: routeSpec.method,
          access: routeSpec.access,
          supportsAccessPolicy: isRecordAccessRoute(routeName),
        });
      }
    );

    return rows;
  }, [container?.routes, editableRoutes]);

  const policyRoutes = useMemo(
    () => routeRows.filter((route) => route.supportsAccessPolicy),
    [routeRows],
  );

  const handleAllRoutesToggle = useCallback(
    (flag: RouteBooleanFlag, value: boolean) => {
      if (!container?.routes) return;

      const updatedRoutes = Object.fromEntries(
        Object.entries(editableRoutesRef.current).map(
          ([routeName, routeSpec]) =>
            !isContainerRouteAvailable(routeName)
              ? [routeName, routeSpec]
              : [
                  routeName,
                  {
                    ...routeSpec,
                    [flag]:
                      flag === "isAuthenticated" &&
                      !value &&
                      routeSpec.access
                        ? true
                        : value,
                    ...(flag === "isAuthorized" && !value
                      ? { authorizeRole: [] }
                      : {}),
                  },
                ],
        ),
      );

      commitRoutes(updatedRoutes);
    },
    [commitRoutes, container?.routes],
  );

  // Handle isActive toggle
  const handleIsActiveToggle = useCallback(
    (route: RouteRow) => {
      if (!container?.routes) return;

      const currentRoute = editableRoutesRef.current[route.routeName];
      const updatedRoutes = toggleContainerRouteFlag(
        editableRoutesRef.current,
        route.routeName,
        "isActive",
        !currentRoute?.isActive,
      );

      commitRoutes(updatedRoutes);

    },
    [commitRoutes, container?.routes]
  );

  // Handle isAuthenticated toggle
  const handleIsAuthenticatedToggle = useCallback(
    (route: RouteRow) => {
      if (!container?.routes) return;

      const currentRoute = editableRoutesRef.current[route.routeName];
      if (currentRoute?.access && currentRoute.isAuthenticated) {
        return;
      }
      const updatedRoutes = toggleContainerRouteFlag(
        editableRoutesRef.current,
        route.routeName,
        "isAuthenticated",
        !currentRoute?.isAuthenticated,
      );

      commitRoutes(updatedRoutes);

    },
    [commitRoutes, container?.routes]
  );

  const handleAccessPolicySave = useCallback(
    (policy: RecordAccessPolicy | undefined) => {
      if (!policyRouteName) return;
      commitRoutes(
        updateContainerRouteSpec(
          editableRoutesRef.current,
          policyRouteName,
          {
            access: policy,
            ...(policy ? { isAuthenticated: true } : {}),
          },
        ),
      );
      setPolicyRouteName(null);
    },
    [commitRoutes, policyRouteName],
  );

  const handleBulkAccessPolicySave = useCallback(
    (policy: RecordAccessPolicy | undefined, routeNames: string[] = []) => {
      const selected = new Set(routeNames);
      if (selected.size === 0) return;

      const updatedRoutes = Object.fromEntries(
        Object.entries(editableRoutesRef.current).map(([routeName, route]) => {
          if (
            !selected.has(routeName) ||
            !isContainerRouteAvailable(routeName) ||
            !isRecordAccessRoute(routeName)
          ) {
            return [routeName, route];
          }

          const access = normalizeRecordAccessPolicy(
            policy
              ? {
                  any: policy.any,
                  ...(routeAllowsAssignments(routeName)
                    ? { assign: policy.assign }
                    : {}),
                }
              : undefined,
          );
          return [
            routeName,
            { ...route, access, ...(access ? { isAuthenticated: true } : {}) },
          ];
        }),
      );

      commitRoutes(updatedRoutes);
      setBulkPolicyRoutes(null);
    },
    [commitRoutes],
  );

  // Handle isAuthorized toggle
  const handleIsAuthorizedToggle = useCallback(
    (route: RouteRow) => {
      if (!container?.routes) return;

      const currentRoute = editableRoutesRef.current[route.routeName];
      const newIsAuthorized = !currentRoute?.isAuthorized;
      const updatedRoutes = updateContainerRouteSpec(
        editableRoutesRef.current,
        route.routeName,
        {
          isAuthorized: newIsAuthorized,
          authorizeRole: newIsAuthorized
            ? currentRoute?.authorizeRole || []
            : [],
        },
      );

      commitRoutes(updatedRoutes);

    },
    [commitRoutes, container?.routes]
  );

  // Handle role permission toggle for a route
  const handleRouteRolePermission = useCallback(
    (route: RouteRow, roleId: string) => {
      if (!container?.routes) return;

      const currentRoute = editableRoutesRef.current[route.routeName];
      const currentAuthorizeRoles = currentRoute?.authorizeRole || [];
      let newAuthorizeRoles: string[];

      if (currentAuthorizeRoles.includes(roleId)) {
        // Remove this role
        newAuthorizeRoles = currentAuthorizeRoles.filter(
          (id: string) => id !== roleId
        );
      } else {
        // Add this role
        newAuthorizeRoles = [...currentAuthorizeRoles, roleId];
      }

      const updatedRoutes = updateContainerRouteSpec(
        editableRoutesRef.current,
        route.routeName,
        { authorizeRole: newAuthorizeRoles },
      );

      commitRoutes(updatedRoutes);

    },
    [commitRoutes, container?.routes]
  );

  const { columns, rowKeys } = useMemo(() => {
    const bulkSwitch = (label: string, flag: RouteBooleanFlag) => {
      if (!isEnableEdit) return undefined;

      const areAllEnabled =
        routeRows.length > 0 && routeRows.every((route) => !!route[flag]);

      return (
        <CheckSwitch
          checked={areAllEnabled}
          onChange={() => handleAllRoutesToggle(flag, !areAllEnabled)}
          ariaLabel={`${t("Set all")} ${label}`}
        />
      );
    };

    const cols: ColumnType[] = [
      { key: t("Route"), isSortable: true },
      { key: t("Method"), isSortable: true },
      {
        key: t("Is Active"),
        isSortable: true,
        headerNode: bulkSwitch(t("Is Active"), "isActive"),
      },
      {
        key: t("Is Authenticated"),
        isSortable: true,
        headerNode: bulkSwitch(t("Is Authenticated"), "isAuthenticated"),
      },
      {
        key: t("Is Authorized"),
        isSortable: true,
        headerNode: bulkSwitch(t("Is Authorized"), "isAuthorized"),
      },
      { key: t("Access Policy"), isSortable: true },
    ];

    const keys = [
      {
        key: "displayName",
        node: (row: RouteRow) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.displayName}</span>
          </div>
        ),
      },
      {
        key: "method",
        node: (row: RouteRow) => (
          <span className="inline-flex px-2 py-1 text-xs font-medium rounded bg-ui-surface-subtle text-ui-foreground">
            {row.method}
          </span>
        ),
      },
      {
        key: "isActive",
        node: (row: RouteRow) => {
          return isEnableEdit ? (
            <CheckSwitch
              checked={!!row.isActive}
              onChange={() => handleIsActiveToggle(row)}
            />
          ) : row.isActive ? (
            <IoCheckmark className="text-ui-success text-2xl" />
          ) : (
            <IoCloseOutline className="text-ui-danger text-2xl" />
          );
        },
      },
      {
        key: "isAuthenticated",
        node: (row: RouteRow) => {
          return isEnableEdit ? (
            <CheckSwitch
              checked={!!row.isAuthenticated}
              onChange={() => handleIsAuthenticatedToggle(row)}
              disabled={!!row.access}
              ariaLabel={`${t("Is Authenticated")} ${row.displayName}`}
            />
          ) : row.isAuthenticated ? (
            <IoCheckmark className="text-ui-primary text-2xl" />
          ) : (
            <IoCloseOutline className="text-ui-danger text-2xl" />
          );
        },
      },
      {
        key: "isAuthorized",
        node: (row: RouteRow) => {
          return isEnableEdit ? (
            <CheckSwitch
              checked={!!row.isAuthorized}
              onChange={() => handleIsAuthorizedToggle(row)}
            />
          ) : row.isAuthorized ? (
            <IoCheckmark className="text-ui-primary text-2xl" />
          ) : (
            <IoCloseOutline className="text-ui-danger text-2xl" />
          );
        },
      },
      {
        key: "accessPolicy",
        node: (row: RouteRow) => {
          if (!row.supportsAccessPolicy) {
            return <span className="text-ui-placeholder">-</span>;
          }
          return (
            <div className="flex min-w-40 items-center justify-between gap-2">
              <span className="text-sm">{summarizeRecordAccessPolicy(row.access)}</span>
              {isEnableEdit && (
                <button
                  type="button"
                  className="text-sm font-medium text-ui-primary hover:underline"
                  onClick={() => setPolicyRouteName(row.routeName)}
                >
                  Edit Policy
                </button>
              )}
            </div>
          );
        },
      },
    ];

    // Adding role columns
    roleItems.forEach((role) => {
      const roleId = role._id;
      const roleName = role.name || "Role";

      cols.push({ key: roleName, isSortable: true });
      keys.push({
        key: roleId,
        node: (row: RouteRow) => {
          // If not authorized, show disabled state
          if (!row.isAuthorized) {
            return <span className="text-ui-placeholder">-</span>;
          }

          const authorizeRoles = row.authorizeRole || [];
          const hasRolePermission = authorizeRoles.includes(roleId);

          return isEnableEdit ? (
            <CheckSwitch
              checked={hasRolePermission}
              onChange={() => handleRouteRolePermission(row, roleId)}
            />
          ) : hasRolePermission ? (
            <IoCheckmark className="text-ui-primary text-2xl" />
          ) : (
            <IoCloseOutline className="text-ui-danger text-2xl" />
          );
        },
      });
    });

    return { columns: cols, rowKeys: keys };
  }, [
    t,
    roleItems,
    isEnableEdit,
    handleIsActiveToggle,
    handleIsAuthenticatedToggle,
    handleIsAuthorizedToggle,
    handleRouteRolePermission,
    handleAllRoutesToggle,
    routeRows,
  ]);

  const filters = useMemo(
    () => [
      {
        label: readOnly ? t("Read-only access") : t("Enable Edit"),
        isUpperSide: true,
        node: (
          readOnly ? null : <SwitchButton checked={isEnableEdit} onChange={setIsEnableEdit} />
        ),
      },
      ...(isEnableEdit && policyRoutes.length > 0
        ? [
            {
              label: "",
              isUpperSide: true,
              node: (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkPolicyRoutes(policyRoutes)}
                >
                  {t("Bulk edit policies")}
                </Button>
              ),
            },
          ]
        : []),
    ],
    [t, isEnableEdit, policyRoutes, readOnly]
  );

  if (!container) {
    return <div className="p-4">{t("Loading...")}</div>;
  }

  return (
    <div className="w-full h-full">
      <DataTable
        rowKeys={rowKeys}
        columns={columns}
        rows={routeRows}
        filters={filters}
        title={t("Route Permissions") + ` - ${container?.schemaName || ""}`}
        isSearch={true}
      />
      {policyRouteName && (
        <RouteAccessPolicyEditor
          open
          routeName={policyRouteName}
          fields={container.fields ?? []}
          authFields={authFields}
          policy={editableRoutes[policyRouteName]?.access}
          onClose={() => setPolicyRouteName(null)}
          onSave={handleAccessPolicySave}
        />
      )}
      {bulkPolicyRoutes && (
        <RouteAccessPolicyEditor
          open
          bulkRoutes={bulkPolicyRoutes}
          fields={container.fields ?? []}
          authFields={authFields}
          onClose={() => setBulkPolicyRoutes(null)}
          onSave={handleBulkAccessPolicySave}
        />
      )}
    </div>
  );
};

export default RoutePermissions;
