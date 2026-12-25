import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiChevronRight, FiMenu, FiSearch } from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import { Button } from "../components/ui";
import { useGeneralContext } from "../context/General.context";
import { useCurrentProject } from "../hooks/useCurrentProject";
import useTenant from "../hooks/useTenant";
import { systemRoutes } from "../navigation/constants";
import { CommandPalette } from "./CommandPalette";

export function WorkspaceTopBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { isSidebarOpen, setIsSidebarOpen } = useGeneralContext();
  const { currentTenant } = useTenant();
  const { currentProject, isInProject } = useCurrentProject();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const currentRoute = systemRoutes.find((route) => route.path === pathname || (route.path === "/collections" && pathname.startsWith("/collections/")));
  const sectionLabel = currentRoute ? t(currentRoute.name) : t("Workspace");

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-ui-border/80 bg-ui-surface/90 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <div className="md:hidden">
            <Button
              type="button"
              variant="icon"
              aria-label={t("Open navigation")}
              aria-controls="main-navigation"
              aria-expanded={isSidebarOpen}
              onClick={() => setIsSidebarOpen(true)}
            >
              <FiMenu size={18} aria-hidden="true" />
            </Button>
          </div>
          <nav aria-label={t("Workspace breadcrumb")} className="flex min-w-0 items-center gap-1.5 text-xs">
            <Link
              to="/dashboard"
              className="truncate font-medium text-ui-muted transition-colors hover:text-ui-foreground"
            >
              {currentTenant?.name || t("AutoTable")}
            </Link>
            {isInProject && currentProject && (
              <>
                <FiChevronRight className="h-3.5 w-3.5 shrink-0 text-ui-placeholder" aria-hidden="true" />
                <Link
                  to="/dashboard"
                  className="flex min-w-0 items-center gap-1.5 truncate font-medium text-ui-muted transition-colors hover:text-ui-foreground"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      currentProject.isActive ? "bg-ui-success" : "bg-ui-placeholder"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{currentProject.name}</span>
                </Link>
              </>
            )}
            <FiChevronRight className="h-3.5 w-3.5 shrink-0 text-ui-placeholder" aria-hidden="true" />
            <span className="truncate font-semibold text-ui-foreground">{sectionLabel}</span>
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label={`${t("Open command palette")} ⌘K`}
          aria-keyshortcuts="Meta+K Control+K"
          className="ui-focus-ring inline-flex h-8 items-center gap-2.5 rounded-ui-md border border-ui-border bg-ui-surface-subtle/70 px-2.5 text-xs text-ui-muted transition-colors hover:border-ui-border-hover hover:bg-ui-surface hover:text-ui-foreground"
        >
          <FiSearch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{t("Open command palette")}</span>
          <kbd aria-hidden="true" className="hidden rounded border border-ui-border bg-ui-surface px-1.5 py-0.5 font-mono text-[10px] text-ui-muted sm:inline-block">
            ⌘K
          </kbd>
        </button>
      </header>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
