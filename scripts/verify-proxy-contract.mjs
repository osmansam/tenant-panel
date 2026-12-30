import assert from 'node:assert/strict';

// Both transports are exercised: direct panel HTTP and the two-hop HTTPS edge.
export async function verifyProxyUploadLimits({ baseURL, request = fetch }) {
  const send = async (body, contentType) => request(new URL('/api/v1/smoke/body-size', baseURL), { method: 'POST', headers: { 'Content-Type': contentType, 'Content-Length': String(body.length) }, body, signal: AbortSignal.timeout(10000) });
  const boundary = 'autotable-proxy-upload';
  const multipart = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="probe.bin"\r\nContent-Type: application/octet-stream\r\n\r\n`), Buffer.alloc(2 * 1024 * 1024, 65), Buffer.from(`\r\n--${boundary}--\r\n`)]);
  for (const [body, contentType] of [[multipart, `multipart/form-data; boundary=${boundary}`], [Buffer.alloc(10 * 1024 * 1024, 66), 'application/octet-stream'], [Buffer.alloc(25 * 1024 * 1024, 67), 'application/octet-stream']]) {
    const response = await send(body, contentType);
    assert.equal(response.status, 200, `proxy rejected supported ${body.length}-byte body`);
    assert.equal((await response.json()).bytes, body.length, 'upstream did not receive the entire body');
  }
  const rejected = await send(Buffer.alloc(26 * 1024 * 1024, 68), 'application/octet-stream');
  assert.equal(rejected.status, 413, 'proxy must reject a body above the 25 MiB transport ceiling');
  await rejected.arrayBuffer();
}

export async function verifySingleHSTS({ baseURL, request = fetch }) {
  let policy;
  for (const [pathname, status] of [['/login', 200], ['/api/v1/smoke/proxy', 200], ['/api/v1/smoke/missing', 404]]) {
    const response = await request(new URL(pathname, baseURL), { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, status);
    const header = typeof response.headers.get === 'function' ? response.headers.get('strict-transport-security') : response.headers['strict-transport-security'];
    assert.ok(header, `${pathname}: HSTS is missing`);
    assert.equal(header.split(',').length, 1, `${pathname}: duplicate HSTS headers`);
    assert.match(header, /^max-age=\d+(?:;|$)/i);
    if (policy) assert.equal(header, policy, 'API and HTML paths must expose one consistent HSTS policy');
    policy = header;
    await response.arrayBuffer();
  }
}
