import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import { AuditLogsAuthorizationSection } from "../components/panelComponents/common/AuditLogsAuthorizationSection";
import { PagesSection } from "../components/panelComponents/common/PagesSection";
import { Badge, PageHeader, PageShell, Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui";
import { useUserContext } from "../context/User.context";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { hasManagementPermission } from "../utils/managementPermissions";

const PagesPage: React.FC = () => {
  const { t } = useTranslation();
  const { currentProject, isInProject } = useCurrentProject();
  const { user } = useUserContext();
  const [activeTab, setActiveTab] = useState("pages");

  // If not in project context, redirect to projects page
  if (!isInProject || !currentProject) {
    return <Navigate to="/projects" replace />;
  }

  const projectRoles = user?.roles || [];
  const canConfigureAuditLogs = hasManagementPermission(
    projectRoles,
    "project.audit.configure",
  );

  return (
    <PageShell>
      <PageHeader title={t("Pages")} description={t("Design the pages and navigation of your application.")} context={<><Badge variant="mono">{currentProject.name}</Badge><Badge variant={currentProject.isActive ? "success" : "neutral"}>{currentProject.isActive ? t("Active") : t("Inactive")}</Badge></>} />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList aria-label="Pages sections" className="ui-tabs-line mt-3">
          <TabsTrigger value="pages">Pages</TabsTrigger>
          {canConfigureAuditLogs && (
            <TabsTrigger value="audit-logs">Audit Logs</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="pages" className="py-3">
          <PagesSection />
        </TabsContent>
        {canConfigureAuditLogs && (
          <TabsContent value="audit-logs" className="py-3">
            <AuditLogsAuthorizationSection />
          </TabsContent>
        )}
      </Tabs>
    </PageShell>
  );
};

export default PagesPage;
