// Disposable Docker pilot. Production images are built separately; only the
// integration-tagged API fixture gets explicit loopback provider routing.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import https from 'node:https';
import { verifyProxyUploadLimits, verifySingleHSTS } from './verify-proxy-contract.mjs';
import { verifyOfflineNginx } from './verify-offline-nginx.mjs';
import { verifyNginxLogPrivacy } from './verify-nginx-logging.mjs';
import assert from 'node:assert/strict';

const execute = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backend = resolve(process.env.PILOT_BACKEND_DIR || resolve(root, '../autotable-Go'));
const apiImage = process.env.PILOT_API_IMAGE || 'autotable:container-pilot-20261229';
const panelImage = process.env.PILOT_PANEL_IMAGE || 'tenantpanel:container-pilot-20261229';
const edgeImage = process.env.PILOT_EDGE_IMAGE || 'tenantpanel-edge:container-pilot-20261229';
const collectorImage = process.env.PILOT_CSP_IMAGE || 'tenantpanel-csp:container-pilot-20261229';
const nonce = randomBytes(12).toString('hex');
const prefix = `autotable-security-pilot-${nonce}`;
const label = 'io.autotable.security-pilot';
const temporary = mkdtempSync(resolve(tmpdir(), 'autotable-container-pilot-'));
const output = resolve(root, 'output/playwright/security-pilot'); mkdirSync(output, { recursive: true });
const descriptor = resolve(output, 'fixture.json'), lock = resolve(output, 'stack.lock');
const controlKey = randomBytes(32).toString('hex');
const report = { run: prefix, images: {}, production: false, hosting: false, cleanup: false };
const saveReport = () => writeFileSync(resolve(output, 'container-latest-report.json'), JSON.stringify(report, null, 2), { mode: 0o600 });
const containers = []; let network; let ready; let stopping = false; let fixtureContainer;
const docker = async args => (await execute('docker', args, { timeout: 90000, maxBuffer: 1024 * 1024 })).stdout.trim();
const pause = ms => new Promise(done => setTimeout(done, ms));
async function waitFor(check, description) {
  for (let attempt = 0; attempt < 240; attempt++) {
    if (stopping) throw new Error('Pilot stopped');
    if (await check()) return;
    await pause(500);
  }
  throw new Error(`${description} timed out`);
}
async function cleanup(code = 0) {
  if (stopping) return; stopping = true; ready?.close();
  if (existsSync(descriptor) && JSON.parse(readFileSync(descriptor)).controlKey === controlKey) rmSync(descriptor);
  // Allow the API fixture to drop its own database before removing Mongo.
  if (fixtureContainer) await docker(['stop', '--time', '8', fixtureContainer]).catch(() => {});
  for (const container of [...containers].reverse()) {
    try {
      if (await docker(['inspect', '--format', `{{ index .Config.Labels "${label}" }}`, container]) === nonce) await docker(['rm', '-f', container]);
    } catch { /* An unsuccessful create has no owned container to remove. */ }
  }
  if (network) await docker(['network', 'rm', network]).catch(() => {});
  if (existsSync(lock) && JSON.parse(readFileSync(lock)).controlKey === controlKey) rmSync(lock);
  rmSync(temporary, { recursive: true, force: true });
  const remaining = await docker(['ps', '-aq', '--filter', `label=${label}=${nonce}`]).catch(() => 'unverified');
  const remainingNetworks = await docker(['network', 'ls', '-q', '--filter', `label=${label}=${nonce}`]).catch(() => 'unverified');
  report.cleanup = remaining === '' && remainingNetworks === ''; saveReport();
  if (!report.cleanup) console.error('Container cleanup could not be verified; inspect the task label before retrying.');
  process.exit(code || (report.cleanup ? 0 : 1));
}
process.on('SIGINT', () => void cleanup()); process.on('SIGTERM', () => void cleanup());
function envFile(name, values) {
  const file = resolve(temporary, `${name}.env`);
  writeFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { mode: 0o600 });
  return file;
}
async function run(name, image, options = [], command = []) {
  const container = `${prefix}-${name}`; containers.push(container);
  await docker(['run', '-d', '--pull=never', '--name', container, '--label', `${label}=${nonce}`, '--log-driver=json-file', '--log-opt=max-size=5m', '--log-opt=max-file=2', ...options, image, ...command]);
  return container;
}
const bind = (source, target) => ['--mount', `type=bind,src=${source},dst=${target},readonly`];
try {
  writeFileSync(lock, JSON.stringify({ pid: process.pid, controlKey }), { mode: 0o600, flag: 'wx' });
  for (const image of [apiImage, panelImage, collectorImage, edgeImage, 'mongo:7', 'redis:7-alpine', 'quay.io/keycloak/keycloak:26.8.4', 'nginx:1.28-alpine', 'node:22.22.0-alpine']) report.images[image] = await docker(['image', 'inspect', '--format', '{{.Id}}', image]);
  const apiArchitecture = await docker(['image', 'inspect', '--format', '{{.Architecture}}', apiImage]);
  assert.ok(['amd64', 'arm64'].includes(apiArchitecture), 'Unsupported pilot API architecture');
  report.apiArchitecture = apiArchitecture;
  saveReport();
  network = await docker(['network', 'create', '--label', `${label}=${nonce}`, prefix]);
  const anchor = await run('network', apiImage, ['--network', network, '--publish', '127.0.0.1::443', '--publish', '127.0.0.1::4002', '--publish', '127.0.0.1::8080', '--add-host', 'api.internal:127.0.0.1', '--add-host', 'panel:127.0.0.1', '--add-host', 'csp-reports:127.0.0.1', '--entrypoint', '/bin/sh'], ['-c', 'sleep 3600']);
  const ports = JSON.parse(await docker(['inspect', '--format', '{{json .NetworkSettings.Ports}}', anchor]));
  for (const name of ['443/tcp', '4002/tcp', '8080/tcp']) { assert.ok(ports[name]?.[0], `Docker did not publish ${name}`); assert.equal(ports[name][0].HostIp, '127.0.0.1'); }
  const edgePort = Number(ports['443/tcp'][0].HostPort), apiPort = Number(ports['4002/tcp'][0].HostPort);
  const shared = ['--network', `container:${anchor}`];
  const mongo = await run('mongo', 'mongo:7', [...shared, '--tmpfs', '/data/db:rw,size=1g'], ['mongod', '--bind_ip', '127.0.0.1', '--replSet', 'security-pilot', '--wiredTigerCacheSizeGB', '0.25']);
  const evaluate = async code => { try { await docker(['exec', mongo, 'mongosh', '--quiet', '--eval', code]); return true; } catch { return false; } };
  await waitFor(() => evaluate('if(!db.adminCommand({ping:1}).ok)quit(1)'), 'Mongo startup');
  assert.ok(await evaluate('rs.initiate({_id:"security-pilot",members:[{_id:0,host:"127.0.0.1:27017"}]})'));
  await waitFor(() => evaluate('if(!db.hello().isWritablePrimary)quit(1)'), 'Mongo primary');
  const redisPassword = randomBytes(32).toString('hex');
  const redis = await run('redis', 'redis:7-alpine', [...shared, '--env-file', envFile('redis', { REDIS_PASSWORD: redisPassword }), '--entrypoint', '/bin/sh'], ['-ec', 'exec redis-server --bind 127.0.0.1 --requirepass "$REDIS_PASSWORD" --save "" --appendonly no']);
  await waitFor(async () => { try { return await docker(['exec', redis, '/bin/sh', '-ec', 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli ping']) === 'PONG'; } catch { return false; } }, 'Redis startup');
  const host = 'panel.autotable.test', identityHost = 'identity.autotable-idp.test', productionHost = 'production.autotable.test';
  const localPassword = randomBytes(18).toString('base64url'), idpPassword = randomBytes(18).toString('base64url'), clientSecret = randomBytes(32).toString('hex');
  const certificate = resolve(temporary, 'tls.crt'), privateKey = resolve(temporary, 'tls.key');
  await execute('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '1', '-keyout', privateKey, '-out', certificate, '-subj', `/CN=${host}`, '-addext', `subjectAltName=DNS:${host},DNS:${identityHost},DNS:${productionHost}`]);
  const realm = resolve(temporary, 'realm.json');
  writeFileSync(realm, JSON.stringify({ realm: 'autotable-pilot', enabled: true, sslRequired: 'external', registrationAllowed: false, clients: [{ clientId: 'autotable-pilot', secret: clientSecret, enabled: true, protocol: 'openid-connect', publicClient: false, standardFlowEnabled: true, directAccessGrantsEnabled: false, redirectUris: [`https://${host}/api/v1/tenant/auth/sso/callback`], webOrigins: [`https://${host}`], attributes: { 'pkce.code.challenge.method': 'S256' } }], users: [{ username: 'owner', email: 'owner@pilot.test', emailVerified: true, enabled: true, firstName: 'Pilot', lastName: 'Owner', credentials: [{ type: 'password', value: idpPassword, temporary: false }] }] }), { mode: 0o644 });
  await run('keycloak', 'quay.io/keycloak/keycloak:26.8.4', [...shared, ...bind(realm, '/opt/keycloak/data/import/realm.json')], ['start-dev', '--import-realm', '--http-host=127.0.0.1', '--http-port=8083', `--hostname=https://${identityHost}`, '--hostname-strict=true', '--proxy-headers=xforwarded']);
  await run('collector', collectorImage, shared);
  const config = resolve(temporary, 'app.json'); writeFileSync(config, JSON.stringify({ redis: { host: '127.0.0.1', port: '6379' }, corsWhitelist: [`https://${host}`, `https://${productionHost}`], panel: { host: `https://${host}` } }), { mode: 0o644 });
  const executable = resolve(temporary, 'api-pilot');
  await execute('go', ['build', '-tags=integration', '-o', executable, './cmd/autotable-security-pilot'], { cwd: backend, timeout: 180000, env: { ...process.env, CGO_ENABLED: '0', GOOS: 'linux', GOARCH: apiArchitecture, GOCACHE: process.env.GOCACHE || '/private/tmp/autotable-sso-go-cache' } });
  const apiEnvironment = { NODE_ENV: 'production', AUTOTABLE_CONFIG_FILE: '/run/pilot/app.json', COLLECTION_NAME: `autotable_pilot_${nonce}`, PILOT_MONGO_URI: 'mongodb://127.0.0.1:27017/?replicaSet=security-pilot', PILOT_REDIS_ADDRESS: '127.0.0.1:6379', PILOT_REDIS_PASSWORD: redisPassword, PILOT_LISTEN: '127.0.0.1:4000', PILOT_TLS_ADDRESS: '127.0.0.1:443', PILOT_TLS_CA: '/run/pilot/tls.crt', PILOT_FIXTURE_FILE: '/app/temp/api-fixture.json', PILOT_CONTROL_KEY: controlKey, PILOT_LOCAL_PASSWORD: localPassword, JWT_SECRET: randomBytes(40).toString('hex'), TENANT_JWT_SECRET: randomBytes(40).toString('hex'), MANAGEMENT_MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'), MANAGEMENT_SSO_ENCRYPTION_KEY: randomBytes(32).toString('base64'), MANAGEMENT_SSO_CALLBACK_URL: `https://${host}/api/v1/tenant/auth/sso/callback`, MANAGEMENT_SSO_PANEL_URL: `https://${host}/auth/sso/callback`, MANAGEMENT_SSO_ALLOWED_HOSTS: identityHost, WORKFLOW_CALL_API_ALLOWED_DOMAINS: 'unrelated-workflow.example.test' };
  fixtureContainer = await run('api-fixture', apiImage, [...shared, '--env-file', envFile('api', apiEnvironment), ...bind(config, '/run/pilot/app.json'), ...bind(certificate, '/run/pilot/tls.crt'), ...bind(executable, '/app/api-pilot'), '--entrypoint', '/app/api-pilot']);
  await waitFor(async () => { try { await docker(['exec', anchor, 'wget', '-q', '--spider', 'http://127.0.0.1:4000/health']); return true; } catch { return false; } }, 'API fixture startup');
  await run('panel', panelImage, shared);
  // Use the actual staging edge policy for the panel, plus a test-only provider
  // vhost. Only paths/upstream names and certificate mounts are supplied here.
  let edgeConfig = readFileSync(resolve(backend, 'deploy/staging/edge.conf.template'), 'utf8').replaceAll('${STAGING_HOSTNAME}', host);
  edgeConfig += `\nserver { listen 443 ssl; server_name ${identityHost}; ssl_certificate /run/tls/server.crt; ssl_certificate_key /run/tls/server.key; access_log off; error_log /dev/null crit; location / { proxy_pass http://127.0.0.1:8083; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto https; proxy_set_header X-Forwarded-Host $host; proxy_set_header X-Forwarded-Port 443; } }\n`;
  edgeConfig += '\nserver { listen 4002; access_log off; error_log /dev/null crit; location / { proxy_pass http://127.0.0.1:4000; } }\n';
  edgeConfig += `\nserver { listen 443 ssl; server_name ${productionHost}; ssl_certificate /run/tls/server.crt; ssl_certificate_key /run/tls/server.key; access_log off; error_log /dev/null crit; location / { proxy_pass http://127.0.0.1:4001; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto https; } }\n`;
  const edgeFile = resolve(temporary, 'edge.conf'); writeFileSync(edgeFile, edgeConfig, { mode: 0o644 });
  await run('edge', edgeImage, [...shared, ...bind(edgeFile, '/etc/nginx/conf.d/default.conf'), ...bind(certificate, '/run/tls/server.crt'), ...bind(privateKey, '/run/tls/server.key')]);
  await waitFor(async () => { try { await docker(['exec', anchor, 'wget', '-q', '--spider', 'http://127.0.0.1:8083/realms/autotable-pilot/.well-known/openid-configuration']); return true; } catch { return false; } }, 'Keycloak startup');
  for (const name of ['panel', 'edge']) await docker(['exec', `${prefix}-${name}`, 'nginx', '-t']);
  // Exercise the untouched production entrypoint and ordinary management routes
  // in a separate database. The integration fixture supplies only test OTPs.
  const production = await run('production-api', apiImage, [...shared, '--env-file', envFile('production', { NODE_ENV: 'production', AUTOTABLE_CONFIG_FILE: '/run/pilot/app.json', PORT_NUMBER: '4001', COLLECTION_NAME: `autotable_container_production_${nonce}`, MONGO_URI_BASE: 'mongodb://127.0.0.1:27017/', MONGO_URI_SUFFIX: '?replicaSet=security-pilot', REDIS_PASSWORD: redisPassword, JWT_SECRET: randomBytes(40).toString('hex'), TENANT_JWT_SECRET: randomBytes(40).toString('hex'), MANAGEMENT_MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'), EXTERNAL_API_CREDENTIAL_KEY: randomBytes(32).toString('base64') }), ...bind(config, '/run/pilot/app.json')]);
  const tlsRequest = (url, options = {}) => new Promise((accept, reject) => {
    const target = new URL(url);
    const request = https.request({ hostname: '127.0.0.1', port: edgePort, servername: target.hostname, path: target.pathname + target.search, method: options.method || 'GET', ca: readFileSync(certificate), headers: { Host: target.hostname, ...options.headers } }, response => {
      let body = ''; response.setEncoding('utf8'); response.on('data', chunk => { body += chunk; });
      response.on('end', () => accept({ status: response.statusCode, headers: response.headers, text: async () => body, arrayBuffer: async () => Buffer.from(body), json: async () => JSON.parse(body) }));
    });
    request.setTimeout(5000, () => request.destroy(new Error('TLS pilot request timed out'))); request.on('error', reject); request.end(options.body);
  });
  await waitFor(async () => { try { return (await tlsRequest(`https://${productionHost}/ready`)).status === 200; } catch { return false; } }, 'Production API startup');
  const cookies = new Map();
  const productionCall = async (pathname, payload, method) => {
    const response = await tlsRequest(`https://${productionHost}${pathname}`, { method: method || (payload === undefined ? 'GET' : 'POST'), headers: { Origin: `https://${productionHost}`, Cookie: [...cookies].map(([key,value]) => `${key}=${value}`).join('; '), 'Content-Type': 'application/json' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
    for (const cookie of response.headers['set-cookie'] || []) {
      const [pair] = cookie.split(';'); const at = pair.indexOf('='); const key = pair.slice(0, at), value = pair.slice(at + 1);
      if (value) cookies.set(key, value); else cookies.delete(key);
      if (value && key.includes('tenant_')) assert.ok(/; secure/i.test(cookie) && /; httponly/i.test(cookie));
    }
    const body = await response.text();
    return { status: response.status, headers: response.headers, body: (() => { try { return JSON.parse(body); } catch { return {}; } })() };
  };
  assert.equal((await productionCall('/__pilot/reset', {})).status, 404, 'production binary must not expose test controls');
  assert.equal((await productionCall('/api/v1/tenant/auth/register', { email: 'container-owner@pilot.test', password: localPassword, name: 'Container Owner', tenantName: 'Container Production Smoke', tenantSlug: `container-${nonce}` })).status, 201);
  assert.equal((await productionCall('/api/v1/tenant/auth/session')).body.authenticated, true);
  assert.equal((await productionCall('/api/v1/tenant/auth/mfa/enroll', { password: localPassword })).body.data.code, 'plan_upgrade_required');
  assert.ok(await evaluate(`if(db.getSiblingDB('autotable_container_production_${nonce}').tenants.updateOne({slug:'container-${nonce}'},{$set:{plan:'enterprise'}}).matchedCount!==1)quit(1)`));
  const enrollment = await productionCall('/api/v1/tenant/auth/mfa/enroll', { password: localPassword }); assert.equal(enrollment.status, 200);
  const otpResponse = await fetch(`http://127.0.0.1:${apiPort}/__pilot/otp`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pilot-Key': controlKey }, body: JSON.stringify({ secret: enrollment.body.data.secret }) });
  const confirmation = await productionCall('/api/v1/tenant/auth/mfa/confirm', { enrollmentId: enrollment.body.data.id, code: (await otpResponse.json()).code }); assert.equal(confirmation.status, 200);
  const recovery = confirmation.body.data.recoveryCodes; assert.equal(recovery.length, 10);
  assert.equal((await productionCall('/api/v1/tenant/auth/logout', {})).status, 200);
  assert.equal((await productionCall('/api/v1/tenant/auth/login', { email: 'container-owner@pilot.test', password: localPassword })).body.data.code, 'mfa_required');
  assert.equal((await productionCall('/api/v1/tenant/auth/login', { email: 'container-owner@pilot.test', password: localPassword, mfaCode: recovery[0] })).status, 200);
  assert.equal((await productionCall('/api/v1/tenant/auth/refresh', {})).status, 200);
  assert.equal((await productionCall('/api/v1/tenant/auth/me')).status, 200);
  assert.equal((await productionCall('/api/v1/tenant/auth/security-policy', { mfaMode: 'all', version: 0, password: localPassword, code: recovery[1] }, 'PUT')).status, 200);
  assert.equal((await productionCall('/api/v1/tenant/auth/security-policy/history')).body.data.items.length, 1);
  assert.equal((await productionCall('/api/v1/tenant/auth/mfa/disable', { password: localPassword, code: recovery[2] })).status, 200);
  const restricted = await productionCall('/api/v1/tenant/projects/'); assert.equal(restricted.status, 403); assert.equal(restricted.body.data.code, 'mfa_enrollment_required'); assert.equal(restricted.headers['cache-control'], 'no-store');
  assert.equal((await productionCall('/api/v1/tenant/auth/mfa')).status, 200);
  await docker(['stop', '--time', '8', production]);
  report.production = true; saveReport();
  console.log('Production API image: startup, secure cookies, MFA/recovery, refresh, policy/history and restricted enrollment passed.');
  let hostingVerified = false;
  const verifyHosting = async () => {
    if (hostingVerified) return;
    await docker(['stop', '--time', '8', fixtureContainer]);
    await run('synthetic-upstream', 'node:22.22.0-alpine', [...shared, ...bind(resolve(root, 'scripts/staging-api-fixture.mjs'), '/fixture.mjs')], ['node', '/fixture.mjs']);
    const baseURL = `http://127.0.0.1:${ports['8080/tcp'][0].HostPort}`;
    await waitFor(async () => { try { return (await fetch(`${baseURL}/api/v1/smoke/proxy`)).ok; } catch { return false; } }, 'Synthetic proxy upstream');
    for (const script of ['verify-live-headers.mjs', 'verify-staging-proxy.mjs']) await execute(process.execPath, [resolve(root, 'scripts', script), baseURL], { cwd: root, timeout: 30000 });
    const logs = async () => {
      const values = await Promise.all(['panel', 'edge'].map(name => execute('docker', ['logs', `${prefix}-${name}`], { timeout: 10000, maxBuffer: 2 * 1024 * 1024 })));
      return values.map(value => value.stdout + value.stderr).join('\n');
    };
    const failures = [];
    const check = async (label, operation) => { try { await operation(); } catch (error) { failures.push(`${label}: ${error.message}`); } };
    await check('panel callback privacy', () => verifyNginxLogPrivacy({ baseURL, readLogs: logs }));
    await check('panel uploads', () => verifyProxyUploadLimits({ baseURL }));
    await check('panel HSTS', () => verifySingleHSTS({ baseURL }));
    await check('two-hop uploads', () => verifyProxyUploadLimits({ baseURL: `https://${host}`, request: tlsRequest }));
    await check('edge HSTS', () => verifySingleHSTS({ baseURL: `https://${host}`, request: tlsRequest }));
    await check('offline entrypoint', () => verifyOfflineNginx(panelImage));
    // Route the edge directly to the failing synthetic upstream so its own error
    // path (rather than a normal proxied 502) is exercised in the real image.
    writeFileSync(edgeFile, edgeConfig.replaceAll('http://panel:8080', 'http://127.0.0.1:4000'));
    await docker(['exec', `${prefix}-edge`, 'nginx', '-s', 'reload']);
    await pause(250);
    await check('edge callback privacy', () => verifyNginxLogPrivacy({ baseURL: `https://${host}`, readLogs: logs, request: tlsRequest }));
    await check('edge-only upload ceiling', () => verifyProxyUploadLimits({ baseURL: `https://${host}`, request: tlsRequest }));
    if (failures.length) throw new Error(failures.join('; '));
    hostingVerified = true; report.hosting = true; saveReport();
  };
  writeFileSync(descriptor, JSON.stringify({ controlKey, apiAddress: `http://127.0.0.1:${apiPort}`, localPassword, edgePort, origin: `https://${host}`, issuer: `https://${identityHost}/realms/autotable-pilot`, idpPassword, clientSecret, clientId: 'autotable-pilot' }), { mode: 0o600, flag: 'wx' });
  console.log('Container pilot ready: production panel/edge, isolated real provider, integration-only API fixture.');
  ready = http.createServer(async (request, response) => {
    if (request.method === 'POST' && request.url === '/__container/verify-hosting') {
      if (request.headers['x-pilot-key'] !== controlKey) { response.writeHead(403).end(); return; }
      try { await verifyHosting(); response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ production: true, hosting: true })); }
      catch (error) { console.error(`Hosting verification failed: ${error.message}`); response.writeHead(500).end('Hosting verification failed'); }
      return;
    }
    response.end('ready');
  });
  await new Promise((accept, reject) => { ready.once('error', reject); ready.listen(4186, '127.0.0.1', accept); });
} catch (error) {
  let logs = '';
  for (const container of containers) { try { const result = await execute('docker', ['logs', '--tail', '80', container], { timeout: 5000, maxBuffer: 1024 * 1024 }); logs += `\n${container}\n${result.stdout}${result.stderr}`; } catch { /* Not created yet. */ } }
  writeFileSync(resolve(output, 'container-last-failure.log'), logs, { mode: 0o600 });
  console.error(`Container pilot failed: ${error.message}. Private diagnostics are in output/playwright/security-pilot/container-last-failure.log`); await cleanup(1);
}
