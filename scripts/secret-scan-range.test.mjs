import assert from 'node:assert/strict';
import test from 'node:test';
import { secretScanRange } from './secret-scan-range.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const before = 'a'.repeat(40);
const head = 'b'.repeat(40);
const base = 'c'.repeat(40);

test('PR scans include every commit since its base, including secrets removed at the tip', () => {
  assert.equal(secretScanRange('pull_request', { pull_request: { base: { sha: before }, head: { sha: head } } }), `${before}..${head}`);
});

test('push scans include all newly pushed commits', () => {
  assert.equal(secretScanRange('push', { before, after: head }), `${before}..${head}`);
});

test('new branches use the default branch merge-base and fall back to full reachable history', () => {
  const event = { before: '0'.repeat(40), after: head };
  assert.equal(secretScanRange('push', event, base), `${base}..${head}`);
  assert.equal(secretScanRange('push', event), head);
});

test('ignores branch deletions and manual runs that have no changed commit range', () => {
  assert.equal(secretScanRange('push', { deleted: true, before, after: '0'.repeat(40) }), null);
  assert.equal(secretScanRange('workflow_dispatch', {}), null);
});

test('rejects malformed or option-like revisions rather than passing them to git', () => {
  for (const invalid of [undefined, '', '--all', 'main', `${head};touch file`]) {
    assert.throws(() => secretScanRange('push', { before, after: invalid }), /commit SHA/);
    assert.throws(() => secretScanRange('pull_request', { pull_request: { base: { sha: invalid }, head: { sha: head } } }), /commit SHA/);
  }
});

test('CLI scans full reachable history when a replaced push or PR baseline is unavailable', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'secret-scan-history-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init');
  git('config', 'user.name', 'Secret scan test');
  git('config', 'user.email', 'scan@example.test');
  writeFileSync(join(cwd, 'example.txt'), 'temporary-sensitive-marker\n');
  git('add', '.');
  git('commit', '-m', 'Add temporary marker');
  writeFileSync(join(cwd, 'example.txt'), 'clean tip\n');
  git('commit', '-am', 'Remove marker');
  const tip = git('rev-parse', 'HEAD');
  const bin = join(cwd, 'bin');
  mkdirSync(bin);
  // Exercise the actual CLI and ask git for the history it passes to gitleaks.
  writeFileSync(join(bin, 'gitleaks'), `#!${process.execPath}\nimport { execFileSync } from 'node:child_process';\nconst options = process.argv.find(arg => arg.startsWith('--log-opts=')).slice('--log-opts='.length).split(/\\s+/);\nprocess.stdout.write(execFileSync('git', ['log', '-p', ...options]));\n`, { mode: 0o755 });
  const eventPath = join(cwd, 'event.json');
  const scan = (eventName, event) => {
    writeFileSync(eventPath, JSON.stringify(event));
    return spawnSync(process.execPath, [fileURLToPath(new URL('./secret-scan-range.mjs', import.meta.url))], {
      cwd, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_EVENT_NAME: eventName, GITHUB_EVENT_PATH: eventPath },
    });
  };
  for (const [name, event] of [
    ['push', { before, after: tip }],
    ['pull_request', { pull_request: { base: { sha: before }, head: { sha: tip } } }],
  ]) {
    const result = scan(name, event);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /\+temporary-sensitive-marker/);
    assert.match(result.stdout, /-temporary-sensitive-marker/);
  }
  const missingHead = scan('push', { before: tip, after: head });
  assert.notEqual(missingHead.status, 0, 'An unavailable head must fail closed');
  assert.doesNotMatch(missingHead.stdout, /temporary-sensitive-marker/);

  // A secret can originate in a conflict resolution, absent from both parents.
  git('checkout', '-b', 'left');
  writeFileSync(join(cwd, 'example.txt'), 'left version\n');
  git('commit', '-am', 'Left change');
  git('checkout', '-b', 'right', tip);
  writeFileSync(join(cwd, 'example.txt'), 'right version\n');
  git('commit', '-am', 'Right change');
  assert.throws(() => git('merge', 'left'), /Command failed/);
  writeFileSync(join(cwd, 'example.txt'), 'merge-resolution-sensitive-marker\n');
  git('add', 'example.txt');
  git('commit', '-m', 'Resolve conflict');
  writeFileSync(join(cwd, 'example.txt'), 'clean tip again\n');
  git('commit', '-am', 'Remove merge marker');
  const mergedTip = git('rev-parse', 'HEAD');
  for (const baseline of [before, tip]) {
    const result = scan('push', { before: baseline, after: mergedTip });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^\+merge-resolution-sensitive-marker$/m, 'Merge-only additions must be scanned in normal ranges and full-history fallback');
  }
});
