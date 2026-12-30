# Optional company SSO panel

Company SSO is an optional OIDC pilot. Backend setup, a real provider and HTTPS hosting are prerequisites for activation; none have been created by this change. The backend's `docs/security/tenant-sso.md` is the deployment and protocol contract.

- `/settings/sso`: tenant owner/admin provider configuration. An unconfigured server shows a pending-setup explanation. Client secrets stay in form memory and are never cached or stored locally.
- `/account/security`: on-demand self identity linking/unlinking with current password and optional local MFA. The company card is unmounted while showing one-time MFA recovery codes, an enrollment, or an expired-session screen.
- `/login`: optional company sign-in by workspace slug. Existing password login stays available.
- `/auth/sso/callback`: explicit completion; no automatic consuming request on mount. Local MFA challenges focus the code field. Identity-link completion returns to account security; login applies only the tenant returned by the server.

The panel stores only ordinary user/tenant context after login. Provider tokens, client secrets, MFA codes and continuation handles are not persisted or placed in the query/mutation caches. The API owns HttpOnly browser/continuation cookies. SSO link/unlink and public completion failures are not automatically refreshed or replayed. Cookie-changing SSO start/link/complete requests participate in logout ordering.

SSO sessions cannot switch between tenants. Unlinking or removing/disabling the tenant connection invalidates those sessions; password sign-in remains the recovery path. There is no native SAML, automatic email matching, new-account provisioning, role mapping, SCIM or mandatory SSO in this pilot.

Verification: 216 panel test files / 1,389 tests passed. New tests cover setup permissions/pending state, secret handling, explicit completion, local MFA/focus, safe identity linking, request replay boundaries and logout ordering. Changed-file lint has zero blockers or regressions against the unchanged baseline. The production build passed, retaining the existing bundle-size warning. Hosting/provider interoperability remains pending.

## Review follow-up

The backend now preserves signed SSO evidence in tenant session discovery and invitation account recognition. An opt-in `PrivateRoutes.sso.integration.test.tsx` runs the actual completion page, user context, Axios policy and route verification against real disposable backend endpoints; it asserts successful completion, `/tenant/auth/session`, and `/tenant/auth/me` requests, followed by the protected projects page. The standalone suite skips this test unless the backend fixture supplies `AUTOTABLE_SSO_TEST_API` and synthetic continuation cookies. Run it through the backend integration runner with `AUTOTABLE_TENANT_PANEL_DIR` as documented in the backend SSO guide. It tests the real HTTP contract without replacing the session endpoint; hosted HTTPS cookie/CORS behavior remains a separate check.

Unlink returns `signInRequired`. For a current SSO session, the backend clears tenant auth cookies and the panel completes sign-out, offering a retry if that final request fails. Password sessions remain signed in after unlink. Unlink requests are drained before logout along with other cookie-changing SSO requests. Callback failures clear both short-lived SSO cookies.

A separate real-browser HTTPS pilot now exercises the actual panel/API with a disposable Keycloak 26.8.4 realm. Run `yarn test:security-pilot` after installing the backend's pinned local provider distribution. See the backend's `docs/security/staging-pilot.md` for prerequisites, isolation and hosting limits. This uses task-only test DNS/CA routing; it does not activate SSO in a hosted environment.


## nginx logging review follow-up

The supplied nginx config explicitly uses a query-free access format and retains sanitized callback status/timing entries. Callback-specific raw error logs are suppressed, including case/trailing-slash variants, because nginx upstream failures can otherwise print the full OAuth callback URI. A shared proxy include preserves API headers and WebSocket behavior in both API locations. The Docker image copies that include explicitly.

Staging panel logs now rotate at 5 MB with two files retained. The staging-container workflow runs `scripts/verify-nginx-logging.mjs` against its synthetic upstream and inspects actual container output for OAuth code/state and cookie/authorization/referrer sentinels. It tests both successful callbacks and upstream failures; it does not use a real provider account.

To run the same behavioral regression without Docker, supply an existing local nginx executable:

```sh
NGINX_BINARY=/absolute/path/to/nginx yarn test:nginx-logging
```

The local review used a temporary native nginx 1.28.3 build. No system nginx service was installed or started, no old logs were deleted, and nothing was deployed. Docker container runtime checks remain pending while its engine is stopped.

The combined staging bundle's outer nginx edge received equivalent callback error-log protection after the native probe reproduced the same upstream-failure leak there. Its logging policy also passes when the regression is run with `NGINX_CONFIG=/absolute/path/to/autotable-Go/deploy/staging/edge.conf.template`. That fixture substitutes an owned HTTP listener for the edge TLS configuration and does not validate certificates.


The callback error-log protection also covers `/api/v1/:tenantSlug/:projectSlug/auth/google/callback`, not just the tenant SSO callback. Both nginx hops are tested with synthetic Google code/state sentinels and unavailable upstreams. Staging HSTS now has one canonical source at the TLS edge; it hides upstream copies. Upload and offline-startup regressions are documented in `container-pilot.md`.
