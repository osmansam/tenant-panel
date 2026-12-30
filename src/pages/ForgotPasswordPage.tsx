import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { Button, Input, Label } from "../components/ui";
import { PublicRoutes } from "../navigation/constants";
import { passwordResetErrorMessage, requestPasswordReset } from "../utils/api/passwordReset";

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError("");
    try { await requestPasswordReset(email.trim()); setSent(true); }
    catch (e) { setError(t(passwordResetErrorMessage(e))); }
    finally { setBusy(false); }
  }
  return <AuthShell title={t("Reset your password")} subtitle={t("We will email you a link to choose a new one")}>
    {sent ? <div role="status" className="space-y-3 text-sm text-ui-muted">
      <p>{t("If this account exists, we sent an email with a reset link. It expires in 30 minutes.")}</p>
      <p>{t("Nothing arrived? Check your spam folder, or wait a minute and try again.")}</p>
      <Button type="button" variant="outline" onClick={() => setSent(false)}>{t("Try again")}</Button>
    </div> : <form onSubmit={event => void submit(event)} className="space-y-4" aria-busy={busy}>
      <div className="space-y-2">
        <Label htmlFor="reset-email">{t("Email")}</Label>
        <Input id="reset-email" type="email" autoComplete="username" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
      </div>
      {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{t("Send reset link")}</Button>
    </form>}
    <Link to={PublicRoutes.Login} className="mt-5 block text-sm text-ui-primary">{t("Return to sign in")}</Link>
  </AuthShell>;
}
