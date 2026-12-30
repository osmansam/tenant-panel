# Account MFA and record history

The first enterprise-security release provides two panel destinations:

- `/account/security`: manage the signed-in management account's authenticator-app factor, show ten recovery codes once, replace codes, or disable the factor after password and factor verification. Project users first switch back to their tenant workspace. MFA changes invalidate older management sessions and normally issue a replacement tenant-browser session so recovery codes remain visible during background access checks.
- `/record-history`: project administrators, developers and support users with `project.audit.read` can look up a schema and MongoDB record ID, compare captured fields, and page through retained events. Deleted records can still have retained history. This view is read-only and does not reconstruct missing snapshots or restore records.

The backend requires a stable, independently generated `MANAGEMENT_MFA_ENCRYPTION_KEY` containing 32 random bytes encoded as standard base64. Configure this through the deployment secret manager; no key is generated or applied by this implementation. A missing key disables new enrollment. Independently hashed recovery codes remain usable if the authenticator encryption key becomes unavailable. Keep the key backed up and consistent across API replicas.

Enrollment secrets and recovery codes stay in component memory; only nonsensitive account-security status uses the query cache. MFA setup calls bypass the mutation cache. Password login retains the existing in-memory authentication hook. MFA mutation requests participate in the existing logout drain because they may replace HttpOnly session cookies. MFA failures do not automatically retry a verification code or trigger refresh/logout. Setup expires after ten minutes, OTPs are consumed once, and failures are limited per account in addition to existing HTTP limits.

History is fetched from the management audit API with server-bound project scope. Common credential names, including nested credentials, password fields, tokens and keys, are omitted before diffs reach the browser. Custom sensitive fields still need a data-classification policy. Authored field names inside historical values are preserved exactly.

Backend routes (relative to `/api/v1`):

| Method | Route |
| --- | --- |
| GET | `/tenant/auth/mfa` |
| POST | `/tenant/auth/mfa/enroll` |
| POST | `/tenant/auth/mfa/confirm` |
| POST | `/tenant/auth/mfa/disable` |
| POST | `/tenant/auth/mfa/recovery-codes` |
| GET | `/:tenantSlug/:projectSlug/admin/audit-logs/records/:schemaName/:documentId?page=1&limit=20` |

Password login and invitation reauthentication accept an optional `mfaCode`. The API returns `data.code = mfa_required` after a valid password when a factor is needed; this response never issues a login session.

Review follow-up: pasted login codes are trimmed. Invitation MFA challenges mark the factor as required and focus it above the submit button while preserving the entered account credentials. An unclassified HTTP 401 from a security mutation clears enrollment secrets and offers sign-in; factor and password failures with `mfa_*` error codes remain in the form for correction. No failed MFA mutation is automatically retried. Account-security navigation follows a tenant-workspace switch only when that switch reports success.

Axios classifies expired-session 401s from MFA mutations as `ERR_MANAGEMENT_SESSION_EXPIRED` and retains the original response and request configuration. The transport and panel share a pure error-policy module. Factor/password error codes are preserved, and classification does not refresh, replay the mutation, or automatically close the recovery-code screen. Cookie-replacing MFA routes also participate in the logout drain when called with a trailing slash or query string.

The server renews management sessions from the mutation's committed evidence, including when another device changes the MFA generation between the controller read and mutation. Credential redaction includes common plural/compound aliases such as secret keys, API-key lists, password abbreviations, authorization headers and session IDs. Custom sensitive fields still require explicit classification.

Tenant-enforced MFA, passkeys, enterprise SAML/OIDC, SCIM, privacy-rights operations and formal compliance work remain follow-on releases. This code does not establish GDPR/HIPAA compliance or produce a SOC 2 report.
