import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIVE_RETENTION_DAYS, ARCHIVE_RETENTION_MS, getArchiveStatus, partitionArchivedItems,
  isPng, isSafeBranch, isValidPackageName, isValidWebsiteUrl, isZip,
  makeRunLabel, normalizeAllowedDomains, normalizeBottomNavStyle, normalizeBuildVariant,
  normalizeHexColor, normalizeHttpsOptionalUrl, normalizeOfflineMode, normalizeRepoPath,
  normalizeVersionCode, parseGithubRepoRef,
} from '../js/validate.js';

test('package names', () => {
  assert.equal(isValidPackageName('com.example.app'), true);
  assert.equal(isValidPackageName('org.my_app.v2'), true);
  for (const bad of ['app', 'com.Example.app', 'com.class.app', 'com..app', '1com.app', 'com.example-app']) {
    assert.equal(isValidPackageName(bad), false, bad);
  }
});

test('website urls: https/http allowed, no credentials, no loopback', () => {
  assert.equal(isValidWebsiteUrl('https://example.com/path'), true);
  assert.equal(isValidWebsiteUrl('http://example.com'), true);
  assert.equal(isValidWebsiteUrl('example.com'), true);
  assert.equal(isValidWebsiteUrl('https://user:pass@example.com'), false);
  assert.equal(isValidWebsiteUrl('https://localhost:3000'), false);
  assert.equal(isValidWebsiteUrl('https://127.0.0.1'), false);
});

test('branch names', () => {
  assert.equal(isSafeBranch('main'), true);
  assert.equal(isSafeBranch('feature/login-2'), true);
  assert.equal(isSafeBranch('../etc'), false);
  assert.equal(isSafeBranch('/abs'), false);
  assert.equal(isSafeBranch('bad branch'), false);
});

test('repo paths reject traversal and absolute paths', () => {
  assert.equal(normalizeRepoPath('web/index.html'), 'web/index.html');
  assert.equal(normalizeRepoPath('./a//b.txt'), 'a/b.txt');
  assert.equal(normalizeRepoPath('../x'), null);
  assert.equal(normalizeRepoPath('/etc/passwd'), null);
  assert.equal(normalizeRepoPath('a\\b'), null);
  assert.equal(normalizeRepoPath('C:/x'), null);
});

test('run label, versionCode, hex color, and github url helpers', () => {
  assert.equal(makeRunLabel('com.example.shop', 3, '4bd4ca65-a166-488f'), 'com.example.shop-v3-4bd4ca');
  assert.equal(normalizeVersionCode('7'), 7);
  assert.equal(normalizeVersionCode('0'), null);
  assert.equal(normalizeHexColor('#ABCDEF'), '#abcdef');
  assert.equal(normalizeHexColor('bad'), '#2563eb');
  assert.equal(parseGithubRepoRef('https://github.com/gh-builder-android/GHbuilder.git'), 'gh-builder-android/GHbuilder');
});

test('png and zip signatures', () => {
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const dv = new DataView(png.buffer);
  dv.setUint32(16, 512);
  dv.setUint32(20, 512);
  assert.equal(isPng(png), true);
  dv.setUint32(16, 100);
  dv.setUint32(20, 100);
  assert.equal(isPng(png), false);
  assert.equal(isZip(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0])), true);
  assert.equal(isZip(new Uint8Array([0x00, 0x01, 0x02, 0x03])), false);
});

test('15-day archive retention status and automatic expiry partitioning', () => {
  assert.equal(ARCHIVE_RETENTION_DAYS, 15);
  const start = Date.UTC(2026, 11, 1, 10, 0, 0);
  const archivedAt = new Date(start).toISOString();

  const day1 = getArchiveStatus(archivedAt, start + 12 * 3600 * 1000);
  assert.equal(day1.expired, false);
  assert.equal(day1.daysLeft, 15);

  const day14 = getArchiveStatus(archivedAt, start + 14 * 86400000);
  assert.equal(day14.expired, false);
  assert.equal(day14.daysLeft, 1);

  const exactExpiry = getArchiveStatus(archivedAt, start + ARCHIVE_RETENTION_MS);
  assert.equal(exactExpiry.expired, true);
  assert.equal(exactExpiry.daysLeft, 0);

  const pastExpiry = getArchiveStatus(archivedAt, start + 16 * 86400000);
  assert.equal(pastExpiry.expired, true);

  const items = [
    { id: 'keep-me', archivedAt: new Date(start + 2 * 86400000).toISOString() },
    { id: 'auto-delete-me', archivedAt },
  ];
  const partitioned = partitionArchivedItems(items, start + ARCHIVE_RETENTION_MS);
  assert.deepEqual(partitioned.active.map((x) => x.id), ['keep-me']);
  assert.deepEqual(partitioned.expired.map((x) => x.id), ['auto-delete-me']);
});

test('allowed domains, nav styles, offline modes, build variants, and optional URLs', () => {
  assert.deepEqual(
    normalizeAllowedDomains('https://auth.example.com:8443/login, *.cdn.example.net, invalid, AUTH.example.com'),
    ['auth.example.com', '*.cdn.example.net'],
  );
  assert.equal(normalizeAllowedDomains('http://localhost:3000').length, 0);

  assert.equal(normalizeBottomNavStyle('floating'), 'floating');
  assert.equal(normalizeBottomNavStyle('weird'), 'classic');

  assert.equal(normalizeOfflineMode('cache_first'), 'cache_first');
  assert.equal(normalizeOfflineMode('other'), 'card');

  assert.equal(normalizeBuildVariant('debug'), 'debug');
  assert.equal(normalizeBuildVariant('other'), 'release');

  assert.equal(normalizeHttpsOptionalUrl('https://cdn.example.com/ota.json'), 'https://cdn.example.com/ota.json');
  assert.equal(normalizeHttpsOptionalUrl('javascript:alert(1)'), '');
});

