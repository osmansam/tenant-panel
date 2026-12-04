import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const gypCLI = require.resolve('node-gyp/bin/node-gyp.js');
const tar = createRequire(gypCLI)('tar');
const execute = promisify(execFile);
const version = '22.22.0';

async function fixture(t, wrongChecksum = false, delayedTrailer = false) {
  const root = await mkdtemp(path.join(tmpdir(), 'tenant-native-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, `node-v${version}`);
  await mkdir(path.join(source, 'include/node'), { recursive: true });
  await writeFile(path.join(source, 'include/node/node.h'), '// local fixture header\n');
  await writeFile(path.join(source, 'include/node/noise.h'), randomBytes(65536));
  await writeFile(path.join(source, 'common.gypi'), '{}\n');
  await writeFile(path.join(source, 'ignored.txt'), 'not a build header');
  const filename = `node-v${version}-headers.tar.gz`;
  const archive = path.join(root, filename);
  await tar.create({ cwd: root, file: archive, gzip: true }, [`node-v${version}`]);
  const archiveBytes = await readFile(archive);
  const bytes = delayedTrailer ? Buffer.concat([archiveBytes, gzipSync(Buffer.alloc(1024))]) : archiveBytes;
  const digest = wrongChecksum ? '0'.repeat(64) : createHash('sha256').update(bytes).digest('hex');
  const server = createServer((request, response) => {
    if (request.url === `/v${version}/${filename}`) {
      if (!delayedTrailer) return response.end(bytes);
      response.setHeader('Content-Length', bytes.length);
      response.write(archiveBytes);
      const timer = setTimeout(() => response.end(bytes.subarray(archiveBytes.length)), 50);
      response.once('close', () => clearTimeout(timer));
      return;
    }
    if (request.url === `/v${version}/SHASUMS256.txt`) return response.end(`${digest}  ${filename}\n`);
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const cache = path.join(root, 'cache');
  const args = ['install', `--target=${version}`, `--devdir=${cache}`, `--dist-url=http://127.0.0.1:${server.address().port}`, '--loglevel=warn'];
  const install = extra => execute(process.execPath, [gypCLI, ...args, ...extra], { timeout: 15_000 });
  return { archive, cache, install };
}

async function assertInstalled(cache) {
  assert.equal(await readFile(path.join(cache, version, 'include/node/node.h'), 'utf8'), '// local fixture header\n');
  await assert.rejects(readFile(path.join(cache, version, 'ignored.txt')), { code: 'ENOENT' });
}

test('native build helper extracts locally supplied Node headers with the patched archive dependency', async t => {
  const { archive, cache, install } = await fixture(t);
  await install([`--tarball=${archive}`]);
  await assertInstalled(cache);
});

test('native build helper extracts streamed Node headers and validates their checksum', async t => {
  const { cache, install } = await fixture(t);
  await install([]);
  await assertInstalled(cache);
});

test('native build helper rejects a mismatched downloaded-header checksum without installing headers', async t => {
  const { cache, install } = await fixture(t, true);
  await assert.rejects(install([]), error => {
    assert.match(error.stderr, /not match remote/);
    return true;
  });
  await assert.rejects(readFile(path.join(cache, version, 'include/node/node.h')), { code: 'ENOENT' });
});

test('native build helper cannot skip checksum validation when archive entries finish before the response', async t => {
  const { cache, install } = await fixture(t, true, true);
  await assert.rejects(install([]));
  await assert.rejects(readFile(path.join(cache, version, 'include/node/node.h')), { code: 'ENOENT' });
});

test('native build helper accepts a valid checksum covering the complete delayed response', async t => {
  const { cache, install } = await fixture(t, false, true);
  await install([]);
  await assertInstalled(cache);
});
