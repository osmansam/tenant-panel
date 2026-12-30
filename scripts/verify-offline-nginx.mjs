import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, chmod, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
const execute = promisify(execFile);

// Intercept only the external package-manager operation. The image's actual
// entrypoint/config and nginx process still start on a network-free container.
export async function verifyOfflineNginx(image) {
  const temporary = await mkdtemp(path.join(tmpdir(), 'autotable-offline-nginx-'));
  const name = `autotable-offline-nginx-${randomBytes(8).toString('hex')}`;
  const shim = path.join(temporary, 'apk');
  await writeFile(shim, '#!/bin/sh\necho package-lookup > /tmp/offline-apk-probe\nexit 1\n'); await chmod(shim, 0o755);
  let created = false;
  const started = Date.now();
  try {
    await execute('docker', ['run', '-d', '--pull=never', '--name', name, '--label', 'io.autotable.offline-nginx=true', '--network', 'none', '--add-host', 'api.internal:127.0.0.1', '--add-host', 'csp-reports:127.0.0.1', '--env', 'PATH=/probe:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', '--mount', `type=bind,src=${shim},dst=/probe/apk,readonly`, image], { timeout: 10000 });
    created = true;
    let ready = false;
    while (Date.now() - started < 8000) {
      try { await execute('docker', ['exec', name, 'wget', '-q', '-O', '/dev/null', 'http://127.0.0.1:8080/login'], { timeout: 1000 }); ready = true; break; }
      catch { await new Promise(done => setTimeout(done, 100)); }
    }
    let called = false;
    try { await execute('docker', ['cp', `${name}:/tmp/offline-apk-probe`, path.join(temporary, 'called')], { timeout: 2000 }); await access(path.join(temporary, 'called')); called = true; } catch { /* No package lookup occurred. */ }
    assert.equal(called, false, 'nginx entrypoint attempted a runtime package lookup on an offline network');
    assert.ok(ready, 'nginx must start offline within the bounded readiness window');
    return { offlineStartupMs: Date.now() - started };
  } finally {
    if (created) await execute('docker', ['rm', '-f', name], { timeout: 10000 });
    await rm(temporary, { recursive: true, force: true });
  }
}
