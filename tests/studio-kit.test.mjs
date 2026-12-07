import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQrMatrix,
  generateAppAdsTxt,
  generateAssetLinksJson,
  generatePrivacyPolicy,
  HTML_STARTER_TEMPLATES,
} from '../js/studio-kit.js';

test('buildQrMatrix generates valid square finder patterns for GitHub release URLs', () => {
  const url = 'https://github.com/octocat/ghbuilder-studio/releases/download/build-123456/app-release.apk';
  const grid = buildQrMatrix(url);
  assert.ok(Array.isArray(grid) && grid.length >= 29);
  assert.equal(grid.length, grid[0].length);
  // Top-left 7x7 finder border checks
  assert.equal(grid[0][0], 1);
  assert.equal(grid[0][6], 1);
  assert.equal(grid[6][0], 1);
  assert.equal(grid[3][3], 1);
  assert.equal(grid[1][1], 0);
});

test('generatePrivacyPolicy accurately reflects enabled permissions and SDKs', () => {
  const res = generatePrivacyPolicy({
    appName: 'Shop Demo',
    packageName: 'com.demo.shop',
    contactEmail: 'privacy@demo.com',
    permissions: { camera: true, location: true },
    admobAppId: 'ca-app-pub-1234567890123456~1234567890',
    hasFirebase: true,
  });
  assert.match(res.md, /Shop Demo/);
  assert.match(res.md, /com\.demo\.shop/);
  assert.match(res.md, /Camera/);
  assert.match(res.md, /Location/);
  assert.match(res.md, /AdMob/);
  assert.match(res.md, /Firebase/);
  assert.match(res.html, /mailto:privacy@demo\.com/);
});

test('starter HTML templates include viewport meta and non-empty markup', () => {
  for (const key of ['bio', 'business', 'utility']) {
    assert.ok(HTML_STARTER_TEMPLATES[key].includes('viewport'));
  }
});

test('developer verification generators emit valid assetlinks.json and app-ads.txt', () => {
  const jsonText = generateAssetLinksJson({
    packageName: 'com.demo.shop',
    sha256: 'aa:bb:cc:dd',
  });
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed[0].target.package_name, 'com.demo.shop');
  assert.equal(parsed[0].target.sha256_cert_fingerprints[0], 'AA:BB:CC:DD');
  assert.deepEqual(parsed[0].relation, ['delegate_permission/common.handle_all_urls']);

  const adsWithId = generateAppAdsTxt({ admobAppId: 'ca-app-pub-1234567890123456~1234567890' });
  assert.equal(adsWithId.trim(), 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0');

  const adsFallback = generateAppAdsTxt({});
  assert.equal(adsFallback.trim(), 'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0');
});
