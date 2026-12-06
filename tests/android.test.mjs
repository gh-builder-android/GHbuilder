import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateProject, xmlEscape } from '../js/android.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const base = { appName: 'Tom & Jerry <Beta>', packageName: 'com.example.app', versionName: '1.2.3', minSdk: 24, startUrl: null, icon: null };

test('project contains the package path and bundled assets', () => {
  const files = generateProject(base, new Map([['index.html', enc.encode('<h1>hi</h1>')]]));
  assert.ok(files.has('app/src/main/java/com/example/app/MainActivity.java'));
  assert.ok(files.has('app/src/main/assets/www/index.html'));
  const gradle = dec.decode(files.get('app/build.gradle'));
  assert.match(gradle, /applicationId 'com\.example\.app'/);
  assert.match(gradle, /minSdk 24/);
  assert.match(gradle, /compileSdk 36/);
  assert.match(gradle, /targetSdk 36/);
});

test('gradle file starts with plugins block before any statement', () => {
  const gradle = dec.decode(generateProject(base, new Map()).get('app/build.gradle'));
  assert.ok(gradle.indexOf('plugins {') < gradle.indexOf('def ksPath'));
});

test('website url becomes the start url', () => {
  const files = generateProject({ ...base, startUrl: 'https://example.com/a?b=1' }, new Map());
  const activity = dec.decode(files.get('app/src/main/java/com/example/app/MainActivity.java'));
  assert.ok(activity.includes('"https://example.com/a?b=1"'));
});

test('app name is xml-escaped', () => {
  const strings = dec.decode(generateProject(base, new Map()).get('app/src/main/res/values/strings.xml'));
  assert.ok(strings.includes('Tom &amp; Jerry &lt;Beta&gt;'));
  assert.equal(xmlEscape('"x"'), '&quot;x&quot;');
});

test('icon is copied to every density', () => {
  const icon = new Uint8Array([1, 2, 3]);
  const files = generateProject({ ...base, icon }, new Map());
  for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    assert.ok(files.has(`app/src/main/res/mipmap-${d}/ic_launcher.png`));
  }
});

test('invalid version and minSdk are rejected', () => {
  assert.throws(() => generateProject({ ...base, versionName: '1.0; rm' }, new Map()));
  assert.throws(() => generateProject({ ...base, minSdk: 99 }, new Map()));
  assert.throws(() => generateProject({ ...base, versionCode: 0 }, new Map()));
});

test('permissions, versionCode, themeColor, and fullscreen are applied', () => {
  const files = generateProject({
    ...base,
    versionCode: 5,
    themeColor: '#112233',
    fullscreen: true,
    pullToRefresh: false,
    permissions: { internet: true, camera: true, microphone: false, location: false, storage: true, notifications: true },
  }, new Map());
  const gradle = dec.decode(files.get('app/build.gradle'));
  const manifest = dec.decode(files.get('app/src/main/AndroidManifest.xml'));
  const activity = dec.decode(files.get('app/src/main/java/com/example/app/MainActivity.java'));
  assert.match(gradle, /versionCode 5/);
  assert.match(manifest, /android\.permission\.CAMERA/);
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
  assert.match(manifest, /android\.permission\.READ_MEDIA_IMAGES/);
  assert.doesNotMatch(manifest, /android\.permission\.RECORD_AUDIO/);
  assert.doesNotMatch(manifest, /android\.permission\.ACCESS_FINE_LOCATION/);
  assert.match(activity, /"#112233"/);
  assert.match(activity, /FULLSCREEN = true/);
  assert.match(activity, /PULL_TO_REFRESH = false/);
});
