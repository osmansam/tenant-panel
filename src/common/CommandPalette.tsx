import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiCornerDownLeft, FiSearch, FiSidebar } from "react-icons/fi";
import { MdArrowBack } from "react-icons/md";
import { useLocation, useNavigate } from "react-router-dom";
import { useModalFocus } from "../hooks/useModalFocus";
import { Input } from "../components/ui";
import { useGeneralContext } from "../context/General.context";
import { useUserContext } from "../context/User.context";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { systemRoutes } from "../navigation/constants";
import { useSwitchBackToTenant } from "../utils/api/auth";
import { hasManagementPermission } from "../utils/managementPermissions";
import { getIconByName, getMenuIcon } from "../utils/menuIcons";

interface CommandItem {
  id: string;
  label: string;
  section: string;
  keywords: string;
  icon: React.ReactNode;
  active?: boolean;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useUserContext();
  const { isInProject, currentProject } = useCurrentProject();
  const { isSidebarOpen, setIsSidebarOpen, resetGeneralContext } = useGeneralContext();
  const { switchBackToTenant } = useSwitchBackToTenant();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  useModalFocus(dialogRef, open, onClose, inputRef);
  useEffect(() => { if (open) document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView?.({ block: "nearest" }); }, [activeIndex, listId, open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const visibleRoutes = systemRoutes.filter((route) => {
      if (!route.isOnSidebar) return false;
      if (route.path === "/domains") return isInProject && hasManagementPermission(user?.roles, "project.domains.read");
      if (route.path === "/members") return isInProject && hasManagementPermission(user?.roles, "project.members.read");
      if (route.path === "/settings") return hasManagementPermission(user?.roles, isInProject ? "project.branding.read" : "tenant.branding.read");
      if (route.path === "/integrations") {
        const projectIdentity = isInProject || user?.roleScope === "project" || !!user?.projectId;
        return projectIdentity
          ? isInProject && hasManagementPermission(user?.roles, "project.integrations.read")
          : hasManagementPermission(user?.roles, "tenant.integrations.read");
      }
      if (route.path === "/dashboard") return true;
      if (isInProject) {
        if (route.path === "/project-management" || route.path === "/projects" || route.path === "/external-apis") return false;
        return !route.requiredRoles || route.requiredRoles.some((r) => (user?.roles || []).includes(r));
      }
      if (route.path === "/collections" || route.path === "/pages" || route.path === "/project-management" || route.path === "/localization" || route.path === "/pages/visual-builder") return false;
      return !route.requiredRoles || route.requiredRoles.some((r) => (user?.roles || []).includes(r));
    });

    const routeItems: CommandItem[] = visibleRoutes.map((route) => {
      const Icon = route.icon && /^[A-Z][a-z]+[A-Z]/.test(route.icon)
        ? getIconByName(route.icon)
        : getMenuIcon(route.icon || route.name);
      return {
        id: `route:${route.path}`,
        label: t(route.name),
        section: t("Navigate"),
        keywords: `${route.name} ${route.path}`.toLowerCase(),
        icon: <Icon className="h-4 w-4 text-ui-muted" aria-hidden="true" />,
        active: location.pathname === route.path,
        onSelect: () => {
          resetGeneralContext();
          void navigate(route.path);
          onClose();
        },
      };
    });

    const actionItems: CommandItem[] = [
      {
        id: "action:toggle-sidebar",
        label: isSidebarOpen ? t("Collapse sidebar") : t("Expand sidebar"),
        section: t("Workspace"),
        keywords: "sidebar collapse expand navigation toggle",
        icon: <FiSidebar className="h-4 w-4 text-ui-muted" aria-hidden="true" />,
        onSelect: () => {
          setIsSidebarOpen(!isSidebarOpen);
          onClose();
        },
      },
      ...(isInProject && currentProject
        ? [
            {
              id: "action:back-to-tenant",
              label: t("Switch back to tenant workspace"),
              section: t("Workspace"),
              keywords: `back tenant switch project ${currentProject.name}`.toLowerCase(),
              icon: <MdArrowBack className="h-4 w-4 text-ui-muted" aria-hidden="true" />,
              onSelect: () => {
                void switchBackToTenant();
                onClose();
              },
            },
          ]
        : []),
    ];

    return [...routeItems, ...actionItems];
  }, [currentProject, isInProject, isSidebarOpen, location.pathname, navigate, onClose, resetGeneralContext, setIsSidebarOpen, switchBackToTenant, t, user?.projectId, user?.roleScope, user?.roles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.label.toLowerCase().includes(q) || item.keywords.includes(q));
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length ? (index + 1) % filtered.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length ? (index - 1 + filtered.length) % filtered.length : 0));
    } else if (event.key === "Enter" && filtered[activeIndex]) {
      event.preventDefault();
      filtered[activeIndex].onSelect();
    }
  };

  return (
    <div data-modal-layer="100" className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        data-modal-backdrop-for="workspace-command-palette"
        aria-label={t("Close command palette")}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]"
      />
      <div
        id="workspace-command-palette"
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("Command palette")}
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-ui-border bg-ui-surface shadow-ui-lg"
      >
        <div className="flex items-center gap-2.5 border-b border-ui-border px-3.5 py-2.5">
          <FiSearch className="h-4 w-4 shrink-0 text-ui-muted" aria-hidden="true" />
          <Input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={filtered.length ? `${listId}-${activeIndex}` : undefined}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("Jump to a page or run a workspace action…")}
            aria-label={t("Search commands")}
            className="h-8 w-full border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0"
          />
          <kbd className="hidden rounded border border-ui-border bg-ui-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ui-muted sm:inline-block">
            ESC
          </kbd>
        </div>

        <div id={listId} role="listbox" aria-label={t("Commands")} className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-ui-muted">
              {t("No matching commands or pages.")}
            </div>
          ) : (
            filtered.map((item, index) => {
              const isSelected = index === activeIndex;
              return (
                <button
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? "bg-ui-surface-subtle text-ui-foreground"
                      : "text-ui-foreground/80 hover:bg-ui-surface-subtle/60"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {item.icon}
                    <span className="truncate font-medium">{item.label}</span>
                    {item.active && (
                      <span className="rounded-full bg-ui-border/60 px-1.5 py-0.5 text-[10px] font-medium text-ui-muted">
                        {t("Current")}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-[11px] text-ui-muted">
                    <span>{item.section}</span>
                    {isSelected && <FiCornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
