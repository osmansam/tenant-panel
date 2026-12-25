import { useTranslation } from "react-i18next";
import { FiArrowLeft, FiCompass } from "react-icons/fi";
import { Link } from "react-router-dom";
import { useUserContext } from "../context/User.context";

export function NotFoundPage() {
  const { t } = useTranslation();
  const { user } = useUserContext();
  return (
    <div className="flex min-h-[80dvh] items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md">
        <div aria-hidden="true" className="mx-auto mb-5 flex size-11 items-center justify-center rounded-ui-lg border border-ui-border bg-ui-surface text-ui-muted shadow-ui-sm"><FiCompass size={20} /></div>
        <p className="font-mono text-xs text-ui-muted">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ui-foreground">{t("Page not found")}</h1>
        <p className="mt-2 text-sm leading-6 text-ui-muted">{t("This page may have moved, or the address may be incorrect. You can return to your workspace and continue from there.")}</p>
        <Link to={user ? "/dashboard" : "/login"} className="ui-focus-ring mt-6 inline-flex h-ui-md items-center justify-center gap-2 rounded-ui-md bg-ui-ink px-3.5 text-[13px] font-medium text-white shadow-ui-button transition-colors hover:bg-ui-ink-hover"><FiArrowLeft aria-hidden="true" />{user ? t("Back to dashboard") : t("Go to sign in")}</Link>
      </div>
    </div>
  );
}
