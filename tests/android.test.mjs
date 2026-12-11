import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { generateProject, sealProjectAssets, xmlEscape } from '../js/android.js';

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

test('webview pro features, deep linking, bottom nav, and optional SDKs stay conditional', () => {
  const plain = generateProject(base, new Map());
  assert.doesNotMatch(dec.decode(plain.get('app/build.gradle')), /play-services-ads/);
  assert.doesNotMatch(dec.decode(plain.get('app/build.gradle')), /google-services/);

  const pro = generateProject({
    ...base,
    orientation: 'portrait',
    splashEnabled: true,
    splashBgColor: '#0a0f1d',
    pinchZoom: false,
    exitConfirm: true,
    externalLinks: 'external_browser',
    deepLinkScheme: 'myapp',
    deepLinkHost: 'app.example.com',
    appLock: 'biometric',
    bottomNav: [
      { label: 'Home', url: 'https://example.com', icon: 'home' },
      { label: 'Shop', url: '/shop', icon: 'cart' },
    ],
    admobAppId: 'ca-app-pub-1234567890123456~1234567890',
    admobBannerId: 'ca-app-pub-1234567890123456/1234567890',
    firebaseGoogleServicesJson: new Uint8Array(enc.encode('{"project_info":{"project_id":"demo"}}')),
  }, new Map());

  const proGradle = dec.decode(pro.get('app/build.gradle'));
  const proManifest = dec.decode(pro.get('app/src/main/AndroidManifest.xml'));
  const proActivity = dec.decode(pro.get('app/src/main/java/com/example/app/MainActivity.java'));

  assert.match(proGradle, /play-services-ads/);
  assert.match(proGradle, /firebase-messaging/);
  assert.ok(pro.has('app/google-services.json'));
  assert.ok(pro.has('app/src/main/java/com/example/app/GHFirebaseService.java'));
  assert.match(proManifest, /android:screenOrientation="portrait"/);
  assert.match(proManifest, /android:scheme="myapp"/);
  assert.match(proManifest, /android:host="app\.example\.com"/);
  assert.match(proManifest, /com\.google\.android\.gms\.ads\.APPLICATION_ID/);
  assert.match(proActivity, /GHBridge/);
  assert.match(proActivity, /APP_LOCK_BIO = true/);
  assert.match(proActivity, /OPEN_EXTERNAL = true/);
  assert.match(proActivity, /DownloadManager/);
});

test('r8Shrink enables R8 minify/shrinkResources with proguard rules and cleanUserAgent strips ; wv', () => {
  const plain = generateProject(base, new Map());
  assert.equal(plain.has('app/proguard-rules.pro'), false);
  assert.match(dec.decode(plain.get('app/build.gradle')), /minifyEnabled false/);

  const optimized = generateProject({
    ...base,
    r8Shrink: true,
    cleanUserAgent: true,
  }, new Map());

  const gradle = dec.decode(optimized.get('app/build.gradle'));
  assert.match(gradle, /minifyEnabled true/);
  assert.match(gradle, /shrinkResources true/);
  assert.ok(optimized.has('app/proguard-rules.pro'));
  const proguard = dec.decode(optimized.get('app/proguard-rules.pro'));
  assert.match(proguard, /com\.example\.app\.MainActivity\$GHBridge/);
  assert.match(proguard, /@android\.webkit\.JavascriptInterface/);

  const activity = dec.decode(optimized.get('app/src/main/java/com/example/app/MainActivity.java'));
  assert.match(activity, /replace\("; wv\)", "\)"\)\.replace\("; wv", ""\)/);
});

/**
 * Verify no Java source file has an unclosed string/char literal across lines
 * or unbalanced braces outside strings/comments.
 */
function assertValidJavaLexing(src, label) {
  let inBlockComment = false;
  let braceDepth = 0;
  const lines = src.split('\n');
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln];
    let inString = false;
    let inChar = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inString) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === '"') inString = false;
        continue;
      }
      if (inChar) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === "'") inChar = false;
        continue;
      }
      if (ch === '/' && next === '/') break;
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "'") {
        inChar = true;
        continue;
      }
      if (ch === '{') braceDepth++;
      else if (ch === '}') {
        braceDepth--;
        assert.ok(braceDepth >= 0, `${label}:${ln + 1} unexpected closing brace`);
      }
    }
    assert.equal(inString, false, `${label}:${ln + 1} unclosed string literal: ${line}`);
    assert.equal(inChar, false, `${label}:${ln + 1} unclosed char literal: ${line}`);
  }
  assert.equal(inBlockComment, false, `${label} unclosed block comment`);
  assert.equal(braceDepth, 0, `${label} unbalanced braces (depth=${braceDepth})`);
}

test('generated Java files have no unclosed string literals and GHBridge share newline is properly escaped', () => {
  const configs = [
    base,
    {
      ...base,
      startUrl: 'https://example.com/watch?v=1&list=2',
      customCss: 'body { color: "red";\n background: #fff; }',
      customJs: 'console.log("hello\\nworld");',
      offlineMessage: 'Check "network"\nTry again',
      offlineMode: 'cache_first',
      externalLinks: 'external_browser',
      allowedDomains: ['accounts.example.com', '*.cdn.example.org'],
      remoteConfigUrl: 'https://example.com/notice.json',
      otaBundleUrl: 'https://example.com/ota.json',
      bottomNavStyle: 'floating',
      abiSplit: true,
      r8Shrink: true,
      cleanUserAgent: true,
      bottomNav: [
        { label: 'Home', url: 'https://example.com', icon: 'home' },
        { label: 'News', url: '/news', icon: 'news' },
      ],
      admobAppId: 'ca-app-pub-1234567890123456~1234567890',
      admobBannerId: 'ca-app-pub-1234567890123456/1234567890',
      firebaseGoogleServicesJson: new Uint8Array(enc.encode('{"project_info":{"project_id":"demo"}}')),
    },
  ];

  for (const cfg of configs) {
    const files = generateProject(cfg, new Map());
    for (const [path, bytes] of files) {
      if (path.endsWith('.java')) {
        const javaSrc = dec.decode(bytes);
        assertValidJavaLexing(javaSrc, path);
        if (path.endsWith('MainActivity.java')) {
          assert.ok(
            javaSrc.includes('? "\\n" + url : ""'),
            'MainActivity.java must contain escaped "\\n" in GHBridge.share()',
          );
        }
      }
    }
  }
});

test('vector drawables, smart external_browser routing, cache_first, OTA, ABI split, and GHBridge Pro APIs', () => {
  const files = generateProject({
    ...base,
    startUrl: 'https://myshop.example/app',
    externalLinks: 'external_browser',
    allowedDomains: ['pay.gateway.com', '*.myshop.example'],
    offlineMode: 'cache_first',
    remoteConfigUrl: 'https://myshop.example/notice.json',
    otaBundleUrl: 'https://myshop.example/ota.json',
    bottomNavStyle: 'floating',
    abiSplit: true,
    bottomNav: [
      { label: 'Home', url: '/', icon: 'home' },
      { label: 'Search', url: '/search', icon: 'search' },
      { label: 'Cart', url: '/cart', icon: 'cart' },
    ],
  }, new Map());

  for (const name of ['home', 'search', 'cart', 'user', 'news', 'star']) {
    const vecPath = `app/src/main/res/drawable/ic_nav_${name}.xml`;
    assert.ok(files.has(vecPath), `Missing vector drawable ${vecPath}`);
    assert.match(dec.decode(files.get(vecPath)), /<vector /);
  }

  const gradle = dec.decode(files.get('app/build.gradle'));
  assert.match(gradle, /abi\s*\{/);
  assert.match(gradle, /armeabi-v7a/);
  assert.match(gradle, /universalApk true/);
  assert.match(gradle, /if\s*\(!isBundleTask\)/);
  assert.match(gradle, /ghbNoAbiSplit/);

  const activity = dec.decode(files.get('app/src/main/java/com/example/app/MainActivity.java'));
  assert.match(activity, /BOTTOM_NAV_FLOATING = true/);
  assert.match(activity, /CACHE_FIRST_OFFLINE = true/);
  assert.match(activity, /OTA_BUNDLE_URL = "https:\/\/myshop\.example\/ota\.json"/);
  assert.match(activity, /REMOTE_CONFIG_URL = "https:\/\/myshop\.example\/notice\.json"/);
  assert.match(activity, /isForMainFrame/);
  assert.match(activity, /hasGesture/);
  assert.match(activity, /hasFinishedInitialLoad/);
  assert.match(activity, /isOwnOrAllowedHost/);
  assert.match(activity, /onCreateWindow/);

  for (const method of ['isNativeApp', 'openExternal', 'notify', 'batteryLevel', 'isOnline', 'setStatusBarColor', 'torch']) {
    const retType = (method === 'isNativeApp' || method === 'isOnline' || method === 'torch') ? 'boolean' : method === 'batteryLevel' ? 'int' : 'void';
    assert.ok(activity.includes(`public ${retType} ${method}(`), `Missing GHBridge method: ${method}`);
  }
});

test('encryptAssets seals sensitive config strings, emits GHVault/GHBuilderSeal, passes Java lexing, and encrypts www with AES-256-GCM', async () => {
  const secretUrl = 'https://private-vault-api.internal/secret-path';
  const secretJs = 'window.__SECRET_TOKEN__="tok_987654";';
  const htmlCode = '<!doctype html><html><body><h1>Sealed App</h1></body></html>';
  const files = generateProject({
    ...base,
    startUrl: secretUrl,
    customJs: secretJs,
    customCss: '.secret-box { display: block; }',
    allowedDomains: ['vault.cdn.internal'],
    encryptAssets: true,
    bottomNav: [
      { label: 'Home', url: secretUrl, icon: 'home' },
      { label: 'Data', url: '/data', icon: 'news' },
    ],
  }, new Map([['index.html', enc.encode(htmlCode)], ['app/main.js', enc.encode(secretJs)]]));

  assert.ok(files.has('app/src/main/java/com/example/app/GHVault.java'));
  assert.ok(files.has('GHBuilderSeal.java'));
  assert.ok(files.has('ghbuilder-vault-seal.json'));

  const activity = dec.decode(files.get('app/src/main/java/com/example/app/MainActivity.java'));
  const vaultJava = dec.decode(files.get('app/src/main/java/com/example/app/GHVault.java'));
  const sealJava = dec.decode(files.get('GHBuilderSeal.java'));

  assertValidJavaLexing(activity, 'MainActivity.java (sealed)');
  assertValidJavaLexing(vaultJava, 'GHVault.java');
  assertValidJavaLexing(sealJava, 'GHBuilderSeal.java');

  // Sensitive strings must not sit in plaintext inside MainActivity.java
  assert.equal(activity.includes(secretUrl), false);
  assert.equal(activity.includes('tok_987654'), false);
  assert.equal(activity.includes('vault.cdn.internal'), false);
  assert.match(activity, /GHVault\.s\(0\)/);
  assert.match(activity, /shouldInterceptRequest/);
  assert.match(activity, /appassets\.ghb\.local/);
  assert.match(activity, /VAULT_SEALED = true/);

  // Verify WebCrypto sealing round-trip for offline assets
  const sealMeta = JSON.parse(dec.decode(files.get('ghbuilder-vault-seal.json')));
  const sealedMap = await sealProjectAssets(files);
  assert.equal(sealedMap.has('GHBuilderSeal.java'), false);
  assert.equal(sealedMap.has('ghbuilder-vault-seal.json'), false);
  assert.equal(sealedMap.has('app/src/main/assets/www/index.html'), false);

  const expectedHash = createHash('sha256').update(`${sealMeta.salt}:index.html`).digest('hex');
  const binPath = `app/src/main/assets/v/${expectedHash}.bin`;
  assert.ok(sealedMap.has(binPath), `Expected encrypted blob at ${binPath}`);

  const blob = sealedMap.get(binPath);
  const iv = blob.subarray(0, 12);
  const cipher = blob.subarray(12);
  const rawKey = Buffer.from(sealMeta.key, 'base64');
  const cryptoKey = await webcrypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt']);
  const plainBuf = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, cipher);
  assert.equal(dec.decode(new Uint8Array(plainBuf)), htmlCode);
});



