import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useUserContext } from "../context/User.context";
import { Button, Checkbox, Input, Label, PageHeader, PageShell, Section } from "../components/ui";
import * as api from "../utils/api/sso";

export default function TenantSSOPage() {
  const { user } = useUserContext();
  const { t } = useTranslation();
  const permitted = user?.roleScope === "tenant" && user.roles?.some(role => ["tenant_owner", "tenant_admin"].includes(role));
  return <PageShell width="content"><PageHeader title={t("Company SSO")} description={t("Connect your workspace to an existing company identity provider.")} />
    {!permitted ? <p role="alert">{t("Open your tenant workspace as an owner or administrator to manage company sign-in.")}</p> : <TenantSSOConfiguration key={`${user.id}/${user.tenantId}`} tenantID={user.tenantId || ""} />}
  </PageShell>;
}
function TenantSSOConfiguration({ tenantID }: { tenantID: string }) {
  const { t } = useTranslation();
  const config = useQuery({ queryKey: ["company-sso-config", tenantID], queryFn: ({ signal }) => api.fetchSSOConfig(signal), retry: false, refetchOnWindowFocus: false });
  if (config.isPending) return <p role="status">{t("Loading company sign-in settings")}</p>;
  if (config.error || !config.data) return <p role="alert">{t("Company sign-in settings could not be loaded. Sign in again or try later.")}</p>;
  if (!config.data.available && !config.data.connection) return <Section className="max-w-2xl space-y-3 p-5"><p role="status">{t("Company sign-in is awaiting server setup. Ask your operator to enable the connection service before adding a provider.")}</p><p className="text-sm text-ui-muted">{t("Password sign-in remains available. No identity provider account is required until you are ready to connect one.")}</p></Section>;
  return <SSOConfigForm key={config.data.connection?.version || 0} config={config.data} reload={() => { void config.refetch(); }} />;
}
function SSOConfigForm({ config, reload }: { config: api.SSOConfiguration; reload: () => void }) {
  const { t } = useTranslation();
  const existing = config.connection;
  const [issuer, setIssuer] = useState(existing?.issuer || "");
  const [clientID, setClientID] = useState(existing?.clientId || "");
  const [secret, setSecret] = useState("");
  const [enabled, setEnabled] = useState(existing?.enabled || false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try { await api.saveSSOConfig({ issuer: issuer.trim(), clientId: clientID.trim(), clientSecret: secret, enabled, version: existing?.version || 0 }); setSecret(""); reload(); }
    catch (e) { setError(t(api.ssoErrorMessage(e))); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (busy) return; setBusy(true); setError("");
    try { await api.removeSSOConfig(); setSecret(""); reload(); }
    catch (e) { setError(t(api.ssoErrorMessage(e))); }
    finally { setBusy(false); }
  }
  return <Section className="max-w-2xl space-y-5 p-5 sm:p-6">
    <p className="text-sm text-ui-muted">{t("This optional connection uses OpenID Connect. A SAML provider requires a broker that exposes OpenID Connect. Users link their own identities in Account security; workspace roles stay unchanged.")}</p>
    <div className="space-y-2"><Label htmlFor="sso-callback">{t("Provider redirect URI")}</Label><Input id="sso-callback" readOnly value={config.callbackUrl} /></div>
    <form onSubmit={event => void save(event)} className="space-y-4" aria-busy={busy}>
      <div className="space-y-2"><Label htmlFor="sso-issuer">{t("Issuer URL")}</Label><Input id="sso-issuer" type="url" autoComplete="off" required maxLength={2048} readOnly={!!existing} disabled={busy || !config.available} value={issuer} onChange={e => setIssuer(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="sso-client">{t("Client ID")}</Label><Input id="sso-client" autoComplete="off" required maxLength={512} readOnly={!!existing} disabled={busy || !config.available} value={clientID} onChange={e => setClientID(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="sso-secret">{t(existing ? "Replace client secret (optional)" : "Client secret")}</Label><Input id="sso-secret" type="password" autoComplete="new-password" required={!existing} maxLength={8192} disabled={busy || !config.available} value={secret} onChange={e => setSecret(e.target.value)} /></div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={enabled} onChange={e => setEnabled(e.target.checked)} disabled={busy || !config.available} />{t("Allow company sign-in")}</label>
      <p className="text-sm text-ui-muted">{t("Saving changes invalidates existing company sign-in sessions. Password sign-in stays available. To change the issuer or client ID, remove this connection and ask users to link again.")}</p>
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <Button type="submit" disabled={busy || !config.available}>{t("Save company connection")}</Button>
    </form>
    {existing && (removing ? <div className="space-y-3"><p>{t("Remove this connection and all linked identities? Existing company sessions will require password sign-in.")}</p><Button variant="outline" disabled={busy} onClick={() => void remove()}>{t("Confirm removal")}</Button><Button variant="outline" disabled={busy} onClick={() => setRemoving(false)}>{t("Cancel")}</Button></div> : <Button variant="outline" disabled={busy} onClick={() => setRemoving(true)}>{t("Remove company connection")}</Button>)}
  </Section>;
}
