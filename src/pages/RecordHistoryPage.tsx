import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUserContext } from "../context/User.context";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { hasManagementPermission } from "../utils/managementPermissions";
import { fetchRecordHistory, type RecordHistoryEntry } from "../utils/api/recordHistory";
import { getMFAErrorCode, PLAN_UPGRADE_REQUIRED } from "../utils/mfaErrors";
import { Badge, Button, EmptyState, Input, Label, PageHeader, PageShell, ResourceLoading, Section } from "../components/ui";

export default function RecordHistoryPage() {
  const { t } = useTranslation();
  const { user } = useUserContext();
  const { currentProject, isInProject } = useCurrentProject();
  if (!isInProject || !currentProject) return <Navigate to="/projects" replace />;
  if (user?.roleScope !== "project" || user.projectId !== currentProject.id || !hasManagementPermission(user.roles, "project.audit.read")) return <div role="alert" className="p-8">{t("Audit access required")}</div>;
  if (!user.tenantSlug || !currentProject.slug) return <div role="alert" className="p-8">{t("Reopen the project to view record history.")}</div>;
  return <HistoryLookup key={`${user.id}/${user.tenantId}/${currentProject.id}/${JSON.stringify(user.roles)}`} tenantSlug={user.tenantSlug} projectSlug={currentProject.slug} />;
}

function HistoryLookup({ tenantSlug, projectSlug }: { tenantSlug: string; projectSlug: string }) {
  const { t } = useTranslation();
  const [schema, setSchema] = useState("");
  const [recordID, setRecordID] = useState("");
  const [selection, setSelection] = useState<{ schema: string; recordID: string }>();
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ["record-history", tenantSlug, projectSlug, selection, page],
    queryFn: ({ signal }) => fetchRecordHistory({ tenantSlug, projectSlug, schema: selection!.schema, recordID: selection!.recordID, page, limit: 20 }, signal),
    enabled: !!selection,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  function submit(event: FormEvent) { event.preventDefault(); setPage(1); setSelection({ schema: schema.trim(), recordID: recordID.trim() }); }

  return <PageShell width="content">
    <PageHeader title={t("Record change history")} description={t("See who changed a record and compare the captured field values.")} />
    <Section className="space-y-4 p-5 sm:p-6">
      <form onSubmit={submit} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <div className="space-y-2"><Label htmlFor="history-schema">{t("Schema name")}</Label><Input id="history-schema" required pattern="[A-Za-z_][A-Za-z0-9_-]{0,127}" maxLength={128} placeholder="customers" value={schema} onChange={e => { setSchema(e.target.value); setSelection(undefined); }} /></div>
        <div className="space-y-2"><Label htmlFor="history-record">{t("Record ID")}</Label><Input id="history-record" required pattern="[a-fA-F0-9]{24}" maxLength={24} value={recordID} onChange={e => { setRecordID(e.target.value); setSelection(undefined); }} /></div>
        <Button type="submit">{t("View history")}</Button>
      </form>
      <p className="text-xs leading-5 text-ui-muted">{t("History contains retained audit events only. Older or unrecorded changes may be unavailable. Common credential fields are omitted.")}</p>
    </Section>
    {selection && <div className="mt-5 space-y-4" aria-live="polite" aria-busy={history.isFetching}>
      {history.isLoading ? <ResourceLoading label={t("Loading record history")} /> : getMFAErrorCode(history.error) === PLAN_UPGRADE_REQUIRED ? <EmptyState role="alert" title={t("Record history is not included in your plan")} description={t("Upgrade your workspace to Pro or higher to see who changed a record.")} /> : history.error ? <EmptyState role="alert" title={t("Record history could not be loaded")} description={t("Check the record details and your connection, then retry.")} action={<Button variant="outline" onClick={() => void history.refetch()}>{t("Try again")}</Button>} /> : history.data && <>
        {history.data.historyDays && <p className="text-xs text-ui-muted">{t("Your plan shows changes from the last {{count}} days.", { count: history.data.historyDays })}</p>}
        {history.data.items.length === 0 ? <EmptyState title={t("No retained changes found")} description={t("No captured audit events match this record in the selected project.")} /> : <ol className="space-y-4" aria-label={t("Record history events")}>
          {history.data.items.map(entry => <li key={entry.id}><HistoryEvent entry={entry} /></li>)}
        </ol>}
        {history.data.totalPages > 1 && <nav aria-label={t("Record history pages")} className="flex items-center justify-between gap-3">
          <Button variant="outline" disabled={page <= 1 || history.isFetching} onClick={() => setPage(value => value - 1)}>{t("Previous page")}</Button>
          <span className="text-sm text-ui-muted">{page} / {history.data.totalPages}</span>
          <Button variant="outline" disabled={page >= history.data.totalPages || history.isFetching} onClick={() => setPage(value => value + 1)}>{t("Next page")}</Button>
        </nav>}
      </>}
    </div>}
  </PageShell>;
}

function HistoryEvent({ entry }: { entry: RecordHistoryEntry }) {
  const { t } = useTranslation();
  return <Section className="space-y-4 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2"><Badge>{entry.action.replace(/_/g, " ")}</Badge><span className="font-medium">{entry.userDisplayName || t("System or unknown actor")}</span></div>
      <time dateTime={entry.timestamp} className="text-xs text-ui-muted">{new Date(entry.timestamp).toLocaleString()}</time>
    </div>
    {!entry.detailsAvailable ? <p className="text-sm text-ui-muted">{t("Historical values were not captured for this event.")}</p> : entry.changes.length === 0 ? <p className="text-sm text-ui-muted">{t("No visible field changes. Common credential fields are omitted.")}</p> : <div className="overflow-x-auto"><table className="w-full table-fixed text-left text-xs">
      <caption className="sr-only">{t("Captured field changes")}</caption>
      <thead><tr className="border-b border-ui-border text-ui-muted"><th scope="col" className="w-1/4 px-2 py-2">{t("Field")}</th><th scope="col" className="px-2 py-2">{t("Before")}</th><th scope="col" className="px-2 py-2">{t("After")}</th></tr></thead>
      <tbody>{entry.changes.map(change => <tr key={change.field} className="border-b border-ui-border/60 last:border-0">
        <th scope="row" className="break-all px-2 py-3 align-top font-mono font-medium">{change.field}</th>
        <td className="px-2 py-3 align-top"><pre className="whitespace-pre-wrap break-all font-mono">{change.added ? t("Not present") : displayValue(change.before)}</pre></td>
        <td className="px-2 py-3 align-top"><pre className="whitespace-pre-wrap break-all font-mono">{change.removed ? t("Not present") : displayValue(change.after)}</pre></td>
      </tr>)}</tbody>
    </table></div>}
  </Section>;
}
function displayValue(value: unknown): string { return typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "null"; }
