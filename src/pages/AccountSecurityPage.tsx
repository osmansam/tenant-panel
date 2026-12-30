import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useUserContext } from "../context/User.context";
import { Badge, Button, Input, Label, PageHeader, PageShell, ResourceLoading, Section } from "../components/ui";
import { useTenantLogout, useSwitchBackToTenant } from "../utils/api/auth";
import { CompanySSOAccount } from "../components/auth/CompanySSOAccount";
import { refreshManagementContext } from "../utils/managementSession";
import * as api from "../utils/api/mfa";

export default function AccountSecurityPage() {
  const { user } = useUserContext();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { switchBackToTenant } = useSwitchBackToTenant();
  async function openTenantSecurity() { if (await switchBackToTenant()) await navigate("/account/security"); }
  if (!user?.id) return null;
  if (user.roleScope === "project") return <PageShell width="content"><PageHeader title={t("Account security")} description={t("Manage two-factor authentication from your tenant workspace.")} /><Button onClick={() => void openTenantSecurity()}>{t("Open tenant account security")}</Button></PageShell>;
  return <AccountSecurity key={`${user.id}/${user.tenantId}`} userID={user.id} tenantID={user.tenantId || ""} required={user.mfaEnrollmentRequired === true} />;
}

function AccountSecurity({ userID, tenantID, required }: { userID: string; tenantID: string; required: boolean }) {
  const { t } = useTranslation();
  const { tenantLogout } = useTenantLogout();
  const { setUser } = useUserContext();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<api.MFAEnrollment>();
  const [finished, setFinished] = useState<api.MFAChangeResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const status = useQuery({
    queryKey: ["management-mfa", userID],
    queryFn: ({ signal }) => api.fetchMFAStatus(signal),
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !finished && !sessionExpired,
  });

  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await operation(); }
    catch (e) {
      setError(t(api.mfaErrorMessage(e)));
      if (api.isMFASessionExpired(e)) { setFinished(previous => previous ? { ...previous, signInRequired: true } : previous); setSessionExpired(true); setEnrollment(undefined); setPassword(""); setCode(""); }
      if (api.getMFAErrorCode(e) === "mfa_enrollment_expired") { setEnrollment(undefined); setCode(""); }
    }
    finally { setBusy(false); }
  }
  function finish(result: api.MFAChangeResult) {
    setFinished(result); setEnrollment(undefined); setPassword(""); setCode("");
  }
  function begin(event: FormEvent) {
    event.preventDefault();
    void run(async () => { setEnrollment(await api.beginMFAEnrollment(password)); setPassword(""); setCode(""); });
  }
  function confirm(event: FormEvent) {
    event.preventDefault();
    if (enrollment) void run(async () => finish(await api.confirmMFAEnrollment(enrollment.id, code.trim())));
  }

  async function continueAfterChange() {
    if (finished?.signInRequired) { await tenantLogout(); return; }
    if (required) {
      const view = await refreshManagementContext();
      localStorage.setItem("user", JSON.stringify(view.user)); setUser(view.user);
      if (view.user.mfaEnrollmentRequired) throw new Error("MFA setup is still required");
    }
    await navigate("/projects");
  }
  return <PageShell width="content">
    <PageHeader title={t("Account security")} description={t("Protect your AutoTable management account with an authenticator app.")} />
    {required && !finished && <p role="status" aria-label={t("Workspace MFA required")} className="mb-4 max-w-2xl rounded-ui-md bg-ui-page p-4 text-sm">{t("This workspace requires two-factor authentication. Finish setup here to continue using workspace and project features.")}</p>}
    <Section className="max-w-2xl space-y-5 p-5 sm:p-6" aria-labelledby="mfa-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="mfa-heading" className="text-base font-semibold">{t("Two-factor authentication")}</h2>
        {!finished && !sessionExpired && status.data && <Badge variant={status.data.enabled ? "success" : "neutral"}>{t(status.data.enabled ? "Enabled" : "Not enabled")}</Badge>}
      </div>
      {error && <p role="alert" className="rounded-ui-md bg-ui-danger-subtle p-3 text-sm text-ui-danger">{error}</p>}
      {finished ? <div className="space-y-4">
        <p role="status" className="text-sm">{t(finished.signInRequired ? "Your security settings were updated. Sign in again to continue." : "Your security settings were updated. Other management sessions have been signed out.")}</p>
        {finished.recoveryCodes?.length ? <>
          <h3 className="font-semibold">{t("Save your recovery codes")}</h3>
          <p className="text-sm text-ui-muted">{t("Each code works once. Keep these somewhere safe outside AutoTable. They will not be shown again.")}</p>
          <ul aria-label={t("Recovery codes")} className="grid gap-2 rounded-ui-md border border-ui-border bg-ui-page p-4 font-mono text-xs sm:grid-cols-2">
            {finished.recoveryCodes.map(value => <li key={value} className="select-all break-all">{value}</li>)}
          </ul>
        </> : null}
        <Button onClick={() => void run(continueAfterChange)} disabled={busy}>{t(finished.signInRequired ? (finished.recoveryCodes?.length ? "I saved my codes — sign in again" : "Sign in again") : (finished.recoveryCodes?.length ? "I saved my codes — continue" : "Continue"))}</Button>
      </div> : sessionExpired ? <Button disabled={busy} onClick={() => void run(async () => { await tenantLogout(); })}>{t("Sign in again")}</Button> : status.isLoading ? <ResourceLoading label={t("Loading account security")} /> : status.error ? <div role="alert" className="space-y-3">
        <p>{t("Account security could not be loaded.")}</p><Button variant="outline" onClick={() => void status.refetch()}>{t("Try again")}</Button>
      </div> : enrollment ? <form onSubmit={confirm} className="space-y-4" aria-busy={busy}>
        <p className="text-sm text-ui-muted">{t("Scan this QR code with your authenticator app, then enter its six-digit code. Setup expires after ten minutes.")}</p>
        <img src={enrollment.qrCodeDataUrl} width={240} height={240} alt={t("Authenticator setup QR code")} className="rounded-ui-md border border-ui-border bg-white p-2" />
        <details className="text-sm"><summary className="cursor-pointer">{t("Enter the setup key manually")}</summary><code className="mt-2 block select-all break-all rounded-ui-md bg-ui-page p-3">{enrollment.secret}</code></details>
        <div className="space-y-2"><Label htmlFor="setup-code">{t("Authenticator code")}</Label><Input id="setup-code" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} disabled={busy} /></div>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{t("Enable two-factor authentication")}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { setEnrollment(undefined); setCode(""); }}>{t("Cancel setup")}</Button></div>
      </form> : status.data?.enabled ? <form className="space-y-4" aria-busy={busy} onSubmit={event => {
        event.preventDefault(); void run(async () => finish(await api.regenerateMFARecoveryCodes(password, code.trim())));
      }}>
        <p className="text-sm text-ui-muted">{t("{{count}} recovery codes remaining", { count: status.data.recoveryCodesRemaining })}</p>
        <p className="text-sm text-ui-muted">{t("Changing these settings signs out existing management sessions. Enter your password and a fresh authenticator or recovery code.")}</p>
        <PasswordField value={password} onChange={setPassword} disabled={busy} />
        <div className="space-y-2"><Label htmlFor="security-code">{t("Authenticator or recovery code")}</Label><Input id="security-code" autoComplete="one-time-code" required maxLength={128} value={code} onChange={e => setCode(e.target.value)} disabled={busy} /></div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" disabled={busy}>{t("Replace recovery codes")}</Button>
          <Button type="button" variant="outline" disabled={busy || !password || !code.trim()} onClick={() => void run(async () => finish(await api.disableMFA(password, code.trim())))}>{t("Disable two-factor authentication")}</Button>
        </div>
      </form> : <form onSubmit={begin} className="space-y-4" aria-busy={busy}>
        <p className="text-sm text-ui-muted">{t("Add a second verification step to your management-account password. You will receive recovery codes during setup.")}</p>
        {status.data?.upgradeRequired ? <p role="status" aria-label={t("Plan upgrade required")} className="rounded-ui-md bg-ui-page p-3 text-sm">{t("Two-factor authentication is not included in your workspace plan. Upgrade to Pro or higher to set it up.")}</p> : !status.data?.available && <p role="status" aria-label={t("MFA setup unavailable")} className="rounded-ui-md bg-ui-page p-3 text-sm">{t("Two-factor setup is unavailable. Ask your administrator to configure the server encryption key.")}</p>}
        <PasswordField value={password} onChange={setPassword} disabled={busy || !status.data?.available || status.data.upgradeRequired === true} />
        <Button type="submit" disabled={busy || !status.data?.available || status.data.upgradeRequired === true || !password}>{t("Set up authenticator")}</Button>
      </form>}
    </Section>
    {!finished && !sessionExpired && !enrollment && <CompanySSOAccount userID={userID} tenantID={tenantID} />}
  </PageShell>;
}

function PasswordField({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  const { t } = useTranslation();
  return <div className="space-y-2"><Label htmlFor="security-password">{t("Current password")}</Label><Input id="security-password" name="password" type="password" autoComplete="current-password" required value={value} onChange={e => onChange(e.target.value)} disabled={disabled} /></div>;
}
