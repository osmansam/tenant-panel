import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { Button, Input, Label } from "../components/ui";
import { PublicRoutes } from "../navigation/constants";
import { completePasswordReset, passwordResetErrorCode, passwordResetErrorMessage } from "../utils/api/passwordReset";

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  // The secret stays in memory only; the effect removes it from the address bar.
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [invalid, setInvalid] = useState(!token);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { window.history.replaceState(window.history.state, "", PublicRoutes.ResetPassword); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) { setError(t("Use a password between 8 and 72 characters.")); return; }
    if (password !== confirmation) { setError(t("The passwords do not match.")); return; }
    setBusy(true); setError("");
    try {
      await completePasswordReset(token, password);
      setPassword(""); setConfirmation(""); setDone(true);
    } catch (e) {
      if (passwordResetErrorCode(e) === "password_reset_invalid") setInvalid(true);
      else setError(t(passwordResetErrorMessage(e)));
    } finally { setBusy(false); }
  }
  return <AuthShell title={t("Choose a new password")}>
    {done ? <p role="status" className="text-sm text-ui-muted">{t("Your password was changed and all devices were signed out. Sign in with your new password.")}</p>
      : invalid ? <div className="space-y-4">
        <p role="alert" className="text-sm text-ui-danger">{t("This link has expired or was already used. Request a new one.")}</p>
        <Link to={PublicRoutes.ForgotPassword} className="block text-sm text-ui-primary">{t("Request a new link")}</Link>
      </div> : <form onSubmit={event => void submit(event)} className="space-y-4" aria-busy={busy} noValidate>
        <div className="space-y-2">
          <Label htmlFor="new-password">{t("New password")}</Label>
          <Input id="new-password" type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} aria-describedby="new-password-help" />
          <p id="new-password-help" className="text-xs text-ui-muted">{t("At least 8 characters.")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">{t("Repeat new password")}</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} />
        </div>
        {error && <p role="alert" className="text-sm text-ui-danger">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{t("Change password")}</Button>
      </form>}
    <Link to={PublicRoutes.Login} className="mt-5 block text-sm text-ui-primary">{t(done ? "Sign in" : "Return to sign in")}</Link>
  </AuthShell>;
}
