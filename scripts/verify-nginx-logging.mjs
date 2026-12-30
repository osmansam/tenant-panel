import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { promisify } from 'node:util';

// Run only against the disposable staging upstream. Inspect actual nginx output,
// including error logs, rather than inferring privacy from config text.
export async function verifyNginxLogPrivacy({ baseURL, readLogs, request = fetch }) {
  const id = randomBytes(8).toString('hex');
  const secrets = ['code', 'state', 'cookie', 'authorization', 'referrer'].map(name => `private-${name}-${id}`);
  const headers = { Cookie: `session=${secrets[2]}`, Authorization: `Bearer ${secrets[3]}`, Referer: `https://identity.example.test/?code=${secrets[4]}` };
  const callback = '/api/v1/tenant/auth/sso/callback';
  const normalPath = `/api/v1/smoke/logs/${id}`;
  const probe = async (pathname, fail = false) => {
    const url = new URL(pathname, baseURL);
    url.search = new URLSearchParams({ code: secrets[0], state: secrets[1], ...(fail ? { fail: 'true' } : {}) }).toString();
    return request(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(5000) });
  };
  const callbackPaths = [callback, `${callback}/`, '/api/v1/TENANT/auth/SSO/callback', '/api/v1/acme/proj/auth/google/callback', '/api/v1/acme/proj/auth/google/callback/', '/api/v1/Acme/Proj/auth/GOOGLE/callback'];
  for (const pathname of callbackPaths) {
    const success = await probe(pathname);
    assert.equal(success.status, 302, 'callback must reach the synthetic upstream');
    await success.arrayBuffer();
    const failure = await probe(pathname, true);
    assert.equal(failure.status, 502, 'callback probe must exercise nginx upstream error logging');
    await failure.arrayBuffer();
  }
  const normal = await probe(normalPath);
  assert.equal(normal.status, 204, 'ordinary API probe must reach the synthetic upstream');
  await normal.arrayBuffer();
  const deadline = Date.now() + 5000;
  let logs;
  do {
    logs = await readLogs();
    if (logs.includes(normalPath)) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  assert.ok(logs.includes(normalPath), 'ordinary request must remain visible in access logs');
  for (const secret of secrets) assert.ok(!logs.includes(secret), 'nginx emitted a synthetic callback/query/header secret');
  for (const pathname of callbackPaths) {
    assert.ok(logs.includes(`${pathname} 302`), 'successful callback must retain a sanitized access entry');
    assert.ok(logs.includes(`${pathname} 502`), 'failed callback must retain its status without leaking request context');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const execute = promisify(execFile);
  await verifyNginxLogPrivacy({ baseURL: process.argv[2] || 'http://127.0.0.1:8080', readLogs: async () => {
    const result = await execute('docker', ['compose', '-f', 'deploy/compose.staging.yml', 'logs', '--no-color', 'panel'], { cwd: fileURLToPath(new URL('../', import.meta.url)), timeout: 5000, maxBuffer: 2 * 1024 * 1024 });
    return result.stdout + result.stderr;
  } });
  console.log('nginx callback success/failure and ordinary API logs omit query/header credentials.');
}
