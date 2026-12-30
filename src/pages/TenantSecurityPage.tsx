import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUserContext } from "../context/User.context";
import { Badge, Button, Input, Label, PageHeader, PageShell, Section, Select, type SelectOption } from "../components/ui";
import * as api from "../utils/api/tenantSecurity";
import { getMFAErrorCode, isMFASessionExpired } from "../utils/api/mfa";

export default function TenantSecurityPage() {
  const { user } = useUserContext(); const { t } = useTranslation();
  const permitted = user?.roleScope === "tenant" && user.roles?.some(role => ["tenant_owner", "tenant_admin"].includes(role));
  return <PageShell width="content"><PageHeader title={t("Workspace security")} description={t("Choose who must use two-factor authentication and review policy changes.")} />
    {!permitted ? <p role="alert">{t("Open your tenant workspace as an owner or administrator to manage workspace security.")}</p> : <WorkspacePolicy key={`${user.id}/${user.tenantId}`} tenantID={user.tenantId || ""} />}
  </PageShell>;
}
function WorkspacePolicy({ tenantID }: { tenantID: string }) {
  const { t } = useTranslation(); const client = useQueryClient();
  const configuration = useQuery({ queryKey: ["tenant-security-policy", tenantID], queryFn: ({ signal }) => api.fetchTenantSecurity(signal), retry: false, refetchOnWindowFocus: false });
  if (configuration.isPending) return <p role="status">{t("Loading workspace security")}</p>;
  if (configuration.error || !configuration.data) return <p role="alert">{t("Workspace security could not be loaded. Verify your access or try again later.")}</p>;
  const config = configuration.data;
  return <div className="max-w-3xl space-y-5">
    <PolicyForm key={config.policy.version} config={config} reload={() => { void configuration.refetch(); }} saved={policy => {
      client.setQueryData(["tenant-security-policy", tenantID], { ...config, policy });
      void client.invalidateQueries({ queryKey: ["tenant-security-history", tenantID] });
    }} />
    <PolicyHistory tenantID={tenantID} />
  </div>;
}
function PolicyForm({ config, reload, saved }: { config: api.TenantSecurityConfiguration; reload: () => void; saved: (policy: api.TenantSecurityPolicy) => void }) {
  const { t } = useTranslation(); const [mode, setMode] = useState(config.policy.mfaMode);
  const [password, setPassword] = useState(""); const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [expired, setExpired] = useState(false); const [conflict, setConflict] = useState(false); const [focusCode, setFocusCode] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focusCode && !busy) codeInput.current?.focus(); }, [focusCode, busy]);
  const options: SelectOption<api.TenantMFAMode>[] = ["off", "admins", "all"].map(value => ({ value: value as api.TenantMFAMode, label: t(api.tenantMFAModeLabel(value)) }));
  const unavailable = mode !== "off" && !config.enrollmentAvailable;
  const needsUpgrade = mode !== "off" && !config.plan.mfa;
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setConflict(false);
    try { const policy = await api.saveTenantSecurity(mode, config.policy.version, password, code); setPassword(""); setCode(""); saved(policy); }
    catch (e) {
      setError(t(api.tenantSecurityErrorMessage(e)));
      if (isMFASessionExpired(e)) { setPassword(""); setCode(""); setExpired(true); }
      if (getMFAErrorCode(e) === "security_policy_changed") setConflict(true);
      if (getMFAErrorCode(e) === "mfa_required") setFocusCode(true);
    } finally { setBusy(false); }
  }
  return <Section className="space-y-4 p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">{t("Two-factor requirement")}</h2><Badge>{t("Plan")}: {config.plan.name}</Badge></div>
    {!config.plan.mfa && <p role="status" aria-label={t("Plan upgrade required")} className="text-sm">{t("Requiring two-factor authentication needs the Pro plan or higher. An existing requirement stays active until you turn it off.")}</p>}
    <p className="text-sm text-ui-muted">{t("Requirements apply immediately to management access. Members who have not enrolled can still reach their own MFA setup. Password sign-in stays available for that limited setup access.")}</p>
    {!config.actorMfaEnabled && <p role="status" className="text-sm">{t("Set up your own two-factor authentication before changing workspace security.")} <Link to="/account/security" className="text-ui-primary">{t("Open account security")}</Link></p>}
    <form onSubmit={event => void submit(event)} className="space-y-4" aria-busy={busy}>
      <div className="space-y-2"><Label htmlFor="tenant-mfa-mode">{t("Who must use MFA")}</Label><Select id="tenant-mfa-mode" aria-label={t("Who must use MFA")} options={options} value={options.find(option => option.value === mode) || null} sortOptions={false} searchable={false} clearable={false} disabled={busy || expired || !config.actorMfaEnabled} onChange={selected => { if (selected && "value" in selected) setMode(selected.value); }} /></div>
      {unavailable && <p role="status" className="text-sm">{t("MFA setup is unavailable on the server. A requirement cannot be enabled until enrollment is working.")}</p>}
      {config.actorMfaEnabled && <>
        <div className="space-y-2"><Label htmlFor="policy-password">{t("Current password")}</Label><Input id="policy-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={busy || expired} /></div>
        <div className="space-y-2"><Label htmlFor="policy-code">{t("Fresh authenticator or recovery code")}</Label><Input ref={codeInput} id="policy-code" autoComplete="one-time-code" required maxLength={128} value={code} onChange={e => setCode(e.target.value)} disabled={busy || expired} /></div>
      </>}
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      {expired ? <Link to="/login" className="text-sm text-ui-primary">{t("Sign in again")}</Link> : <Button type="submit" disabled={busy || !config.actorMfaEnabled || unavailable || needsUpgrade || mode === config.policy.mfaMode || !password || !code.trim()}>{t("Save MFA requirement")}</Button>}
      {conflict && <Button type="button" variant="outline" disabled={busy} onClick={reload}>{t("Reload policy")}</Button>}
    </form>
  </Section>;
}
function PolicyHistory({ tenantID }: { tenantID: string }) {
  const { t } = useTranslation(); const [cursor, setCursor] = useState("");
  const history = useQuery({ queryKey: ["tenant-security-history", tenantID, cursor], queryFn: ({ signal }) => api.fetchTenantSecurityHistory(cursor, signal), retry: false, refetchOnWindowFocus: false });
  return <Section className="space-y-4 p-5 sm:p-6"><h2 className="text-base font-semibold">{t("Policy change history")}</h2>
    {history.isPending ? <p role="status">{t("Loading policy history")}</p> : history.error ? <p role="alert">{t("Policy history could not be loaded.")}</p> : !history.data?.items.length ? <p className="text-sm text-ui-muted">{t("No workspace security changes recorded yet.")}</p> : <ol className="space-y-3">{history.data.items.map(event => <li key={event.id} className="rounded-ui-md border border-ui-border p-3 text-sm"><p>{t(api.tenantMFAModeLabel(event.beforeMode))} → {t(api.tenantMFAModeLabel(event.afterMode))}</p><p className="mt-1 text-xs text-ui-muted">{new Date(event.createdAt).toLocaleString()} · {t("Actor account ID")}: <code>{event.actorId}</code> · {t("Policy version")}: {event.version}</p></li>)}</ol>}
    <div className="flex gap-2">{cursor && <Button variant="outline" disabled={history.isFetching} onClick={() => setCursor("")}>{t("Newest changes")}</Button>}{history.data?.nextCursor && <Button variant="outline" disabled={history.isFetching} onClick={() => setCursor(history.data.nextCursor || "")}>{t("Older changes")}</Button>}</div>
  </Section>;
}
