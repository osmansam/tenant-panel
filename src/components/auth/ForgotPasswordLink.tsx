import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PublicRoutes } from "../../navigation/constants";
import { fetchPasswordResetEnabled } from "../../utils/api/passwordReset";

/** Hidden until the server confirms that it can send reset emails. */
export function ForgotPasswordLink() {
  const { t } = useTranslation();
  const { data: enabled } = useQuery({
    queryKey: ["password-reset-enabled"],
    queryFn: ({ signal }) => fetchPasswordResetEnabled(signal),
    retry: false,
    staleTime: 5 * 60_000,
  });
  if (!enabled) return null;
  return <Link to={PublicRoutes.ForgotPassword} className="mt-4 block text-center text-[13px] font-medium text-ui-primary hover:opacity-80">{t("Forgot your password?")}</Link>;
}
