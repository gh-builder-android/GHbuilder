import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIREBASE_CONFIG, formatTotalBuildCount, formatTotalBuildDisplay } from '../js/firebase-stats.js';

test('firebase config uses user apk-builder-gh project and measurementId', () => {
  assert.equal(FIREBASE_CONFIG.projectId, 'apk-builder-gh');
  assert.equal(FIREBASE_CONFIG.authDomain, 'apk-builder-gh.firebaseapp.com');
  assert.equal(FIREBASE_CONFIG.measurementId, 'G-TV9T1YQMLZ');
});

test('formatTotalBuildCount shows up to 99999 exact digits then switches to YouTube-style K/M/B', () => {
  assert.equal(formatTotalBuildCount(0), '0');
  assert.equal(formatTotalBuildCount(-5), '0');
  assert.equal(formatTotalBuildCount(9898), '9898');
  assert.equal(formatTotalBuildCount(99999), '99999');
  assert.equal(formatTotalBuildCount(100000), '100K');
  assert.equal(formatTotalBuildCount(245900), '245K');
  assert.equal(formatTotalBuildCount(999999), '999K');
  assert.equal(formatTotalBuildCount(1000000), '1M');
  assert.equal(formatTotalBuildCount(1250000), '1.2M');
  assert.equal(formatTotalBuildCount(12500000), '12M');
  assert.equal(formatTotalBuildCount(1500000000), '1.5B');

  assert.equal(formatTotalBuildDisplay(9898), '9898+ APK');
  assert.equal(formatTotalBuildDisplay(99999), '99999+ APK');
  assert.equal(formatTotalBuildDisplay(100000), '100K+ APK');
  assert.equal(formatTotalBuildDisplay(1250000), '1.2M+ APK');
});

test('index.html has landing & Settings Total Build elements and Firebase CSP directives', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="landingTotalBuildVal"/);
  assert.match(html, /id="settingsTotalBuildVal"/);
  assert.match(html, /https:\/\/www\.gstatic\.com/);
  assert.match(html, /https:\/\/\*\.googleapis\.com/);
  assert.match(html, /https:\/\/www\.google-analytics\.com/);
});

test('Firebase Hosting config, Firestore rules, and GitHub Action workflow are properly configured', () => {
  const firebaseJson = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
  assert.equal(firebaseJson.hosting.site, 'ghbuilder');
  assert.equal(firebaseJson.hosting.public, '.');
  assert.ok(!firebaseJson.hosting.ignore.includes('template/**'));

  const rc = JSON.parse(readFileSync(new URL('../.firebaserc', import.meta.url), 'utf8'));
  assert.equal(rc.projects.default, 'apk-builder-gh');

  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/stats\/builds/);
  assert.match(rules, /resource\.data\.total \+ 1/);

  const actionWf = readFileSync(new URL('../.github/workflows/firebase-hosting.yml', import.meta.url), 'utf8');
  assert.match(actionWf, /FirebaseExtended\/action-hosting-deploy@v0/);
  assert.match(actionWf, /projectId:\s*apk-builder-gh/);
  assert.match(actionWf, /ghbuilder\.web\.app/);
});

test('index.html exposes OpenGraph and Twitter large social preview image tags', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const expectedImg = 'https://gh-builder-android.github.io/GHbuilder/og-image.png';
  assert.match(html, new RegExp(`property="og:image"\\s+content="${expectedImg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  assert.match(html, new RegExp(`property="og:image:secure_url"\\s+content="${expectedImg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  assert.match(html, /property="og:image:width"\s+content="1038"/);
  assert.match(html, /property="og:image:height"\s+content="545"/);
  assert.match(html, /name="twitter:card"\s+content="summary_large_image"/);
  assert.match(html, new RegExp(`name="twitter:image"\\s+content="${expectedImg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
});
