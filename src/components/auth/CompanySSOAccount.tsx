import { useState, useRef, useEffect, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button, Input, Label, Section } from "../ui";
import { fetchSSOAccount, linkCompanySSO, openSSOProvider, ssoErrorMessage, unlinkCompanySSO } from "../../utils/api/sso";
import { useTenantLogout } from "../../utils/api/auth";
import { getMFAErrorCode } from "../../utils/api/mfa";

export function CompanySSOAccount({ userID, tenantID }: { userID: string; tenantID: string }) {
  const { t } = useTranslation();
  const { tenantLogout } = useTenantLogout();
  const [expanded, setExpanded] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signInRequired, setSignInRequired] = useState(false);
  const [unlinked, setUnlinked] = useState(false);
  const [error, setError] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);
  const status = useQuery({ queryKey: ["company-sso-account", userID, tenantID], queryFn: ({ signal }) => fetchSSOAccount(signal), enabled: expanded && !unlinked, retry: false, refetchOnWindowFocus: false });
  useEffect(() => { if (needsCode && !busy) codeInput.current?.focus(); }, [needsCode, busy]);
  async function finishLogout() {
    try { await tenantLogout(); }
    catch { setError(t("Your identity was unlinked, but sign-out could not finish. Try signing out again.")); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try {
      if (status.data?.linked) {
        const result = await unlinkCompanySSO(password, code);
        setPassword(""); setCode(""); setUnlinked(true); setSignInRequired(result.signInRequired);
        if (result.signInRequired) await finishLogout();
      }
      else { const address = await linkCompanySSO(password, code); setPassword(""); setCode(""); openSSOProvider(address); }
    } catch (e) { setError(t(ssoErrorMessage(e))); if (getMFAErrorCode(e) === "mfa_required") setNeedsCode(true); }
    finally { setBusy(false); }
  }
  return <Section className="mt-5 max-w-2xl space-y-4 p-5 sm:p-6">
    <h2 className="text-base font-semibold">{t("Company sign-in")}</h2>
    <p className="text-sm text-ui-muted">{t("Link an existing company identity to this account. Access and roles remain controlled by your workspace administrator.")}</p>
    {!expanded ? <Button variant="outline" onClick={() => setExpanded(true)}>{t("Manage company identity")}</Button> : unlinked ? <div className="space-y-3"><p role="status">{t("Company identity unlinked. Use your password for your next sign-in.")}</p>{error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}{signInRequired && <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); void finishLogout().finally(() => setBusy(false)); }}>{t("Sign in with your password")}</Button>}</div> : status.isPending ? <p role="status">{t("Loading company identity")}</p> : status.error ? <p role="alert">{t("Company identity could not be loaded. Sign in again or try later.")}</p> : !status.data?.available && !status.data?.linked ? <p role="status">{t("Company sign-in has not been configured for this workspace.")}</p> : <form onSubmit={event => void submit(event)} className="space-y-4" aria-busy={busy}>
      <p>{t(status.data?.linked ? "Your company identity is linked." : "Verify your account, then sign in with your company provider to link it.")}</p>
      <div className="space-y-2"><Label htmlFor="sso-password">{t("Current password")}</Label><Input id="sso-password" type="password" autoComplete="current-password" required disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="sso-link-code">{t("Authenticator or recovery code (if enabled)")}</Label><Input id="sso-link-code" ref={codeInput} required={needsCode} autoComplete="one-time-code" maxLength={128} disabled={busy} value={code} onChange={e => setCode(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <Button type="submit" variant="outline" disabled={busy || !password}>{t(status.data?.linked ? "Unlink company identity" : "Link company identity")}</Button>
    </form>}
  </Section>;
}
