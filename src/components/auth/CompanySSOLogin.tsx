import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Label } from "../ui";
import { openSSOProvider, ssoErrorMessage, startCompanySSO } from "../../utils/api/sso";

export function CompanySSOLogin() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [tenant, setTenant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try { openSSOProvider(await startCompanySSO(tenant)); }
    catch (e) { setError(t(ssoErrorMessage(e))); setBusy(false); }
  }
  return <div className="mt-5 border-t border-ui-border pt-5">
    <Button type="button" variant="outline" className="w-full" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("Sign in with company SSO")}</Button>
    {expanded && <form className="mt-4 space-y-3" onSubmit={event => void submit(event)} aria-busy={busy}>
      <p className="text-sm text-ui-muted">{t("Use the workspace slug supplied by your company administrator. Link your identity in Account security before your first company sign-in.")}</p>
      <Label htmlFor="sso-workspace">{t("Workspace slug")}</Label>
      <Input id="sso-workspace" autoComplete="organization" autoCapitalize="none" spellCheck={false} maxLength={120} required value={tenant} onChange={e => setTenant(e.target.value)} disabled={busy} />
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <Button type="submit" disabled={busy || !tenant.trim()}>{t("Continue to company sign-in")}</Button>
    </form>}
  </div>;
}
