import React, { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  TenantLoginCredentials,
  useGoogleLogin,
  useTenantLogin,
} from "../../utils/api/auth";
import { GenericButton } from "../panelComponents/FormElements/GenericButton";
import TextInput from "../panelComponents/FormElements/TextInput";
import { getMFAErrorCode, mfaErrorMessage } from "../../utils/api/mfa";
import { Input, Label } from "../ui";

interface TenantLoginFormProps {
  onError?: (error: unknown) => void;
}

export const TenantLoginForm: React.FC<TenantLoginFormProps> = ({
  onError,
}) => {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const focusInvalidRef = useRef(false);
  const [credentials, setCredentials] = useState<TenantLoginCredentials>({
    email: "",
    password: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [needsMFA, setNeedsMFA] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [errors, setErrors] = useState<Partial<TenantLoginCredentials>>({});

  useLayoutEffect(() => {
    if (!focusInvalidRef.current) return;
    focusInvalidRef.current = false;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const { tenantLogin } = useTenantLogin(undefined, (error) => {
    setIsLoading(false);
    const code = getMFAErrorCode(error);
    if (code === "mfa_required") {
      setNeedsMFA(true);
      setSubmitError("");
      return;
    }
    if (code?.startsWith("mfa_")) {
      setSubmitError(t(mfaErrorMessage(error)));
      return;
    }
    setSubmitError(t("We could not sign you in. Check your details and try again."));
    if (onError) onError(error);
  });

  useLayoutEffect(() => {
    if (needsMFA) formRef.current?.querySelector<HTMLInputElement>('input[name="mfaCode"]')?.focus();
  }, [needsMFA]);

  const { initiateGoogleLogin } = useGoogleLogin((error) => {
    setSubmitError(t("Google sign-in could not be started. Please try again."));
    if (onError) onError(error);
  });

  const validateForm = (): boolean => {
    const newErrors: Partial<TenantLoginCredentials> = {};

    if (!credentials.email.trim()) {
      newErrors.email = t("Email is required");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email.trim())) {
      newErrors.email = t("Please enter a valid email address");
    }

    if (!credentials.password) {
      newErrors.password = t("Password is required");
    } else if (credentials.password.length < 6) {
      newErrors.password = t("Password must be at least 6 characters");
    }

    if (needsMFA && !credentials.mfaCode?.trim()) newErrors.mfaCode = t("Verification code is required");

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setSubmitError("");
    if (!validateForm()) {
      focusInvalidRef.current = true;
      return;
    }

    setIsLoading(true);
    setErrors({});
    tenantLogin({ ...credentials, email: credentials.email.trim(), ...(credentials.mfaCode !== undefined ? { mfaCode: credentials.mfaCode.trim() } : {}) });
  };

  const handleGoogleLogin = () => {
    initiateGoogleLogin();
  };

  const handleInputChange =
    (field: keyof TenantLoginCredentials) => (value: string) => {
      setSubmitError("");
      setErrors((previous) => ({ ...previous, [field]: undefined }));
      setCredentials((prev) => ({
        ...prev,
        ...(field !== "mfaCode" ? { mfaCode: undefined } : {}),
        [field]: value,
      }));
      if (field !== "mfaCode") setNeedsMFA(false);
    };

  return (
    <div className="w-full">
      <form
        ref={formRef}
        noValidate
        aria-label={t("Sign in")}
        aria-describedby={submitError ? "tenant-auth-error" : undefined}
        data-testid="tenant-login-form"
        aria-busy={isLoading}
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {submitError && <p id="tenant-auth-error" role="alert" className="rounded-ui-md border border-ui-danger/20 bg-ui-danger-subtle p-3 text-sm leading-5 text-ui-danger">{submitError}</p>}
        <TextInput
          label={t("Email")}
          value={credentials.email}
          onChange={handleInputChange("email")}
          type="email"
          name="email"
          autoComplete="username"
          placeholder={t("Enter your email")}
          requiredField={true}
          disabled={isLoading}
          error={errors.email}
          onClear={() => handleInputChange("email")("")}
          isOnClearActive={false}
        />

        <TextInput
          label={t("Password")}
          value={credentials.password}
          onChange={handleInputChange("password")}
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={t("Enter your password")}
          requiredField={true}
          disabled={isLoading}
          error={errors.password}
          isOnClearActive={false}
        />

        {needsMFA && <div className="space-y-2 rounded-ui-md border border-ui-border bg-ui-page p-3">
          <p className="text-sm font-medium">{t("Two-factor authentication")}</p>
          <Label htmlFor="tenant-mfa-code">{t("Authenticator or recovery code")}</Label>
          <Input id="tenant-mfa-code" name="mfaCode" autoComplete="one-time-code" maxLength={128} value={credentials.mfaCode || ""} onChange={e => handleInputChange("mfaCode")(e.target.value)} disabled={isLoading} required aria-invalid={!!errors.mfaCode} aria-describedby={errors.mfaCode ? "tenant-mfa-error" : "tenant-mfa-help"} />
          <p id="tenant-mfa-help" className="text-xs text-ui-muted">{t("Use a code from your authenticator app or one of your saved recovery codes.")}</p>
          {errors.mfaCode && <p id="tenant-mfa-error" className="text-sm text-ui-danger">{errors.mfaCode}</p>}
        </div>}

        <GenericButton
          type="submit"
          disabled={isLoading}
          isLoading={isLoading}
          fullWidth
          data-primary-action="true"
        >
          {t("Login")}
        </GenericButton>
      </form>

      <div className="mt-6">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-ui-border" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-ui-surface px-2 text-ui-muted">
              {t("Or continue with")}
            </span>
          </div>
        </div>

        <GenericButton
          type="button"
          onClick={handleGoogleLogin}
          disabled={isLoading}
          variant="outline"
          fullWidth
          className="mt-4"
        >
          <div className="flex items-center justify-center">
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {t("Continue with Google")}
          </div>
        </GenericButton>
      </div>
    </div>
  );
};
