# Local Docker security pilot

This runner validates local images and disposable test data. It does not deploy staging, select a hosting account, change DNS, enroll a real tenant, push images or read application `.env` files.

Requirements: a running local Docker engine, Go matching the backend module, Node/Yarn and the panel's installed dependencies/Playwright Chromium, plus OpenSSL. The provider runs in its pinned Keycloak container; a host Java/Mongo/Redis installation is not required. Docker must be able to pull the public images below. Preserve the current working trees and use explicit local image tags.

## Build current sources

From the backend checkout:

```sh
AUTOTABLE_CHECK_IMAGE=autotable:container-pilot-20261229 \
  bash scripts/check-container.sh image
```

From the panel checkout:

```sh
docker build \
  --build-arg APP_RELEASE="$(git rev-parse HEAD)" \
  --build-arg VITE_API_URL=/api/v1 \
  --build-arg VITE_RUNTIME_APP_URL=https://panel.autotable.test \
  --build-arg VITE_APP_ENV=security-pilot \
  -t tenantpanel:container-pilot-20261229 .
docker build --target nginx-runtime -t tenantpanel-edge:container-pilot-20261229 .
docker build -f deploy/Dockerfile.csp -t tenantpanel-csp:container-pilot-20261229 .
docker pull mongo:7
docker pull redis:7-alpine
docker pull quay.io/keycloak/keycloak:26.8.4
docker pull nginx:1.28-alpine
docker pull node:22.22.0-alpine
yarn test:security-pilot:containers
```

Rebuild the tags before testing changed application sources. `PILOT_API_IMAGE`, `PILOT_PANEL_IMAGE`, `PILOT_EDGE_IMAGE`, `PILOT_CSP_IMAGE` and `PILOT_BACKEND_DIR` allow explicit alternatives. The recorded local image IDs identify the exact artifacts tested; these local tags are not release or deployment tags.

The panel builder uses a 4 GB Node heap only during compilation and still enforces the existing bundle budgets. Local agent worktrees and nested environment files are excluded from its Docker context. The shared `nginx-runtime` target removes unused vendor modules that pinned an older core revision, installs Alpine's patched nginx package, upgrades stable-branch OS packages and preserves the image's existing nginx global configuration/entrypoint layout. The panel and edge use that same target. The CSP collector also applies available OS package updates. No vulnerability gate or lint/bundle allowance is relaxed.

## What runs

The runner creates a uniquely labelled Docker bridge and disposable containers sharing one test network namespace. Published ports are bound only to `127.0.0.1`; no global hosts or certificate-store changes are needed. Mongo data lives in a task-owned tmpfs. The Mongo, Redis and API-fixture listeners stay on pod loopback. A loopback-bound HTTP relay lets the host runner reach the key-protected fixture controls. Go and Node clients validate the explicit per-run certificate; the isolated Chromium context accepts the disposable certificate without changing system trust.

The unmodified production API entrypoint starts with fresh keys and a separate disposable database. Through HTTPS, its smoke checks registration/session cookies, MFA enrollment, recovery-code login, refresh, policy/history and restricted enrollment access. It also verifies that production does not expose `/__pilot` controls. A generated TOTP is supplied by the integration fixture solely as a test utility.

The existing three browser journeys then run through the actual production panel image and staging edge policy with real Mongo, Redis and Keycloak. Their API fixture is compiled separately with the `integration` tag and mounted only into its test container. That explicit loopback provider routing is absent from the production API binary; live public-provider networking is still a hosted-staging prerequisite.

A fourth test swaps the disposable fixture for the existing synthetic upstream. It checks production nginx headers/CSP/asset caching, cookie/forwarded-protocol/WebSocket proxy behavior, and callback log privacy in stdout and stderr on both successful and failed callbacks. It exercises both panel and edge error paths. The edge-only failure check substitutes the synthetic upstream while preserving its actual callback log policy.

Cleanup stops the API fixture before Mongo, removes only containers/networks carrying this run's ownership label, removes generated keys/credentials and the descriptor/lock, and records its result in ignored `output/playwright/security-pilot/container-latest-report.json`. Images/build caches are retained for inspection. Failure diagnostics remain private/ignored under that directory. The runner uses the same ownership lock as the native pilot and cannot run alongside it.

## Image gates

From the backend checkout, repeat for each locally built production image using a separate report directory:

```sh
AUTOTABLE_CHECK_IMAGE=tenantpanel:container-pilot-20261229 \
AUTOTABLE_CHECK_REPORT_DIR="$PWD/build/container-pilot-panel" \
  bash scripts/check-container.sh scan
```

The existing scanner is digest-pinned, receives an image archive rather than the Docker socket, and rejects OS HIGH/CRITICAL findings or missing/incomplete reports. This is an OS-package gate; it does not attest to every application dependency or a compliance program.

During the initial macOS run, a locked Docker credential helper stalled public Docker Hub lookups. A temporary client configuration with an explicit anonymous Docker Hub entry was used; no saved credentials or user Docker configuration were changed. A normal unlocked client can use the commands above directly.

Hosted staging still needs a server, real hostname/certificate, separate Mongo replica set, provider administration and operational recovery ownership. The staging edge has a separate ingress network so its published listener is reachable, while panel/Redis/collector remain on the private service network. Nothing in this pilot automatically starts that hosted Compose bundle.


## Review hardening — 2026-12-29

The API Dockerfile now cross-compiles with BuildKit `TARGETOS`/`TARGETARCH` on `BUILDPLATFORM`; its runtime follows the requested platform. `scripts/check-container.sh image` follows the default build target unless `AUTOTABLE_CHECK_PLATFORM` is explicitly set, and checks ELF machine type against image architecture before checking non-root permissions. Both arm64 and amd64 builds are covered. The integration fixture also compiles for the selected API image's actual architecture.

Panel and edge error-log exceptions cover both tenant SSO and project Google callbacks, including case/trailing-slash variants. Regression probes check both successful and failing upstream callbacks. Each API proxy accepts the default 25 MiB upload-body ceiling; the Go API retains its smaller per-route limits, such as 10 MiB bulk writes. If an operator raises the API upload limit, both proxy ceilings must be updated as well. Real proxy probes forward a multipart file larger than 1 MiB, 10 MiB and 25 MiB bodies intact, then reject a 26 MiB body. Direct panel, two-hop edge/panel and independent edge-only limits are exercised.

At the staging TLS edge, upstream HSTS is hidden and one `max-age=86400` policy is added, including error responses. The standalone panel retains its one-year policy and hides API-supplied copies. Tests inject a different upstream HSTS value and require one consistent header on HTML, API and error responses.

The shared nginx runtime disables the optional IPv6 auto-edit entrypoint that queried `apk` during startup. An offline Docker probe runs the actual panel entrypoint with package-manager calls intercepted and requires successful startup without any such call. Prepared staging Compose now bounds API and Redis logs as well as nginx and collector logs.

Hosted prerequisites are unchanged: server/account and CPU selection, public DNS/trusted TLS, a separate Mongo replica set, real provider administration, backup/restore ownership and operational monitoring must be reviewed before enabling hosted SSO. Local test certificates and provider routing are not evidence of those hosted properties.
