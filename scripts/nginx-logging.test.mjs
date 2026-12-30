import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { verifyNginxLogPrivacy } from './verify-nginx-logging.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const execute = promisify(execFile);

test('actual nginx logs omit callback credentials on success and upstream failure', { timeout: 20000 }, async t => {
  const binary = process.env.NGINX_BINARY;
  assert.ok(binary, 'Set NGINX_BINARY to a local nginx executable; Docker CI runs the same probe against its real panel container.');
  const temporary = await mkdtemp(path.join(tmpdir(), 'tenant-nginx-logs-'));
  let nginx;
  let upstream;
  t.after(async () => {
    if (nginx && nginx.exitCode === null && nginx.signalCode === null) { const stopped = once(nginx, 'exit'); nginx.kill('SIGTERM'); await stopped; }
    if (upstream?.listening) { upstream.closeAllConnections(); await new Promise(resolve => upstream.close(resolve)); }
    await rm(temporary, { recursive: true, force: true });
  });
  upstream = createServer((request, response) => {
    const url = new URL(request.url, 'http://fixture.test');
    if (/^\/api\/v1\/(?:tenant\/auth\/sso|[^/]+\/[^/]+\/auth\/google)\/callback\/?$/i.test(url.pathname)) {
      if (url.searchParams.get('fail') === 'true') { request.socket.destroy(); return; }
      assert.ok(url.searchParams.get('code')?.startsWith('private-code-'));
      assert.ok(url.searchParams.get('state')?.startsWith('private-state-'));
      return response.writeHead(302, { location: '/auth/sso/callback' }).end();
    }
    response.writeHead(204).end();
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const reservation = createServer(); reservation.listen(0, '127.0.0.1'); await once(reservation, 'listening');
  const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  await mkdir(path.join(temporary, 'logs'));
  await mkdir(path.join(temporary, 'html'));
  const accessPath = path.join(temporary, 'access.log');
  const errorPath = path.join(temporary, 'error.log');
  await writeFile(accessPath, ''); await writeFile(errorPath, '');
  const adapt = text => text.replaceAll('/etc/nginx/security-headers.conf', path.join(root, 'deploy/security-headers.conf'))
    .replaceAll('/etc/nginx/api-proxy.conf', path.join(temporary, 'api-proxy.conf'))
    .replaceAll('${STAGING_HOSTNAME}', '_')
    .replaceAll('http://panel:8080', `http://127.0.0.1:${upstream.address().port}`)
    .replaceAll('http://api.internal:4000', `http://127.0.0.1:${upstream.address().port}`)
    .replaceAll('http://csp-reports:8081', `http://127.0.0.1:${upstream.address().port}`)
    .replaceAll('/var/log/nginx/access.log', accessPath)
    .replaceAll('/usr/share/nginx/html', path.join(temporary, 'html'))
    .replace('listen 8080;', `listen 127.0.0.1:${port};`)
    .replace('listen 443 ssl;', `listen 127.0.0.1:${port};`)
    .replace(/^\s*ssl_(?:certificate|certificate_key|protocols)\s+[^;]+;$/gm, '');
  // An explicitly supplied staging edge template exercises the same log policy
  // on an owned HTTP listener; TLS trust is outside this logging regression.
  let config = adapt(await readFile(process.env.NGINX_CONFIG || path.join(root, 'deploy/nginx.conf'), 'utf8'));
  await writeFile(path.join(temporary, 'api-proxy.conf'), adapt(await readFile(path.join(root, 'deploy/api-proxy.conf'), 'utf8')));
  const configPath = path.join(temporary, 'nginx.conf');
  // Reproduce the official image's inherited combined access log. A server that
  // forgets to choose its safe format must fail this behavioral regression.
  config = `daemon off;\nmaster_process off;\npid ${temporary}/nginx.pid;\nerror_log ${errorPath} error;\nevents {}\nhttp {\naccess_log ${accessPath} combined;\n${config}\n}\n`;
  await writeFile(configPath, config);
  await execute(binary, ['-t', '-p', temporary, '-c', configPath], { timeout: 5000 });
  nginx = spawn(binary, ['-p', temporary, '-c', configPath], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; nginx.stdout.on('data', data => { output += data; }); nginx.stderr.on('data', data => { output += data; });
  const baseURL = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 5000;
  let ready = false;
  while (Date.now() < deadline) {
    try { await fetch(new URL('/api/v1/smoke/ready', baseURL), { signal: AbortSignal.timeout(250) }); ready = true; break; }
    catch { if (nginx.exitCode !== null || nginx.signalCode !== null) break; await new Promise(resolve => setTimeout(resolve, 25)); }
  }
  assert.ok(ready, `nginx failed to become ready: ${output}`);
  await verifyNginxLogPrivacy({ baseURL, readLogs: async () => (await readFile(accessPath, 'utf8')) + (await readFile(errorPath, 'utf8')) + output });
});
