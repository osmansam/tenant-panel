import { useRef, useState, useEffect, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AuthShell } from "../components/auth/AuthShell";
import { Button, Input, Label } from "../components/ui";
import { useUserContext } from "../context/User.context";
import { emitCurrentProjectChange } from "../hooks/useCurrentProject";
import type { User } from "../types";
import { completeCompanySSO, ssoErrorMessage } from "../utils/api/sso";
import { getMFAErrorCode } from "../utils/api/mfa";

export default function SSOCallbackPage() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { setUser } = useUserContext();
  const queryClient = useQueryClient();
  const codeInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [mfaRequired, setMFARequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const callbackResult = new URLSearchParams(search).get("result");
  const failed = callbackResult !== null;
  useEffect(() => { if (mfaRequired && !busy) codeInput.current?.focus(); }, [mfaRequired, busy]);
  async function finish(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try {
      const { data } = await completeCompanySSO(code);
      setCode("");
      if (data.linked) { await navigate("/account/security", { replace: true }); return; }
      const { user, tenant, roles, allTenants } = data;
      const account: User = { id: user.id, _id: user.id, email: user.email, name: user.name, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), role: roles[0] || "user", roles, roleScope: "tenant", tenantId: tenant.id, tenantName: tenant.name, tenantSlug: tenant.slug, allTenants, mfaEnrollmentRequired: data.mfaEnrollmentRequired === true };
      queryClient.clear(); localStorage.removeItem("currentProject"); emitCurrentProjectChange();
      localStorage.setItem("loggedIn", "true"); localStorage.setItem("user", JSON.stringify(account)); localStorage.setItem("currentTenant", JSON.stringify(tenant));
      setUser(account); await navigate(data.mfaEnrollmentRequired ? "/account/security" : "/projects", { replace: true });
    } catch (e) {
      setError(t(ssoErrorMessage(e)));
      if (["mfa_required", "mfa_invalid_code"].includes(getMFAErrorCode(e) || "")) { setMFARequired(true); }
    } finally { setBusy(false); }
  }
  return <AuthShell title={t("Company sign-in")} subtitle={t("Finish signing in to your workspace")}>
    {failed ? <p role="alert" className="mb-4 text-sm text-ui-danger">{t(callbackResult === "not_linked" ? "Sign in with your password and link your company identity in Account security first." : "Company sign-in could not be verified. Start again.")}</p> : <form onSubmit={event => void finish(event)} className="space-y-4" aria-busy={busy}>
      <p className="text-sm text-ui-muted">{t("Continue to finish this browser's company sign-in. Your authenticator may be required.")}</p>
      {mfaRequired && <div className="space-y-2"><Label htmlFor="sso-login-code">{t("Authenticator or recovery code")}</Label><Input ref={codeInput} id="sso-login-code" autoComplete="one-time-code" maxLength={128} required value={code} onChange={e => setCode(e.target.value)} disabled={busy} /></div>}
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <Button type="submit" disabled={busy}>{t("Finish company sign-in")}</Button>
    </form>}
    <Link to="/login" className="mt-5 block text-sm text-ui-primary">{t("Return to sign in")}</Link>
  </AuthShell>;
}
