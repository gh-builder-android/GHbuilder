/**
 * Android WebView project generator (Web2APK-grade)।
 * Supports live URLs, offline HTML/ZIP bundles, configurable permissions, theme color,
 * fullscreen, pull-to-refresh, file chooser, camera/mic, geolocation, and external intents.
 */
import {
  ALLOWED_MIN_SDK,
  DEFAULT_PERMISSIONS,
  VERSION_RE,
  normalizeHexColor,
  normalizeVersionCode,
} from './validate.js?v=5';

const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const ENC = new TextEncoder();

export function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function javaString(value) {
  return JSON.stringify(value);
}

function buildManifestPermissions(perms) {
  const lines = [];
  const features = [];
  if (perms.internet) {
    lines.push('    <uses-permission android:name="android.permission.INTERNET" />');
    lines.push('    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />');
  }
  if (perms.location) {
    lines.push('    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />');
    lines.push('    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />');
    features.push('    <uses-feature android:name="android.hardware.location.gps" android:required="false" />');
  }
  if (perms.camera) {
    lines.push('    <uses-permission android:name="android.permission.CAMERA" />');
    features.push('    <uses-feature android:name="android.hardware.camera" android:required="false" />');
  }
  if (perms.microphone) {
    lines.push('    <uses-permission android:name="android.permission.RECORD_AUDIO" />');
    features.push('    <uses-feature android:name="android.hardware.microphone" android:required="false" />');
  }
  if (perms.storage) {
    lines.push('    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />');
    lines.push('    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />');
    lines.push('    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />');
    lines.push('    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />');
  }
  if (perms.notifications) {
    lines.push('    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />');
  }
  return [...lines, ...(features.length ? ['', ...features] : [])].join('\n');
}

/**
 * @param {{
 *   appName: string,
 *   packageName: string,
 *   versionName: string,
 *   versionCode?: number,
 *   minSdk: number,
 *   startUrl: string|null,
 *   icon: Uint8Array|null,
 *   permissions?: Partial<typeof DEFAULT_PERMISSIONS>,
 *   themeColor?: string,
 *   fullscreen?: boolean,
 *   pullToRefresh?: boolean
 * }} spec
 * @param {Map<string, Uint8Array>} webFiles
 * @returns {Map<string, Uint8Array>}
 */
export function generateProject(spec, webFiles) {
  if (!VERSION_RE.test(spec.versionName)) throw new Error('সংস্করণ সঠিক নয়');
  if (!ALLOWED_MIN_SDK.includes(spec.minSdk)) throw new Error('ন্যূনতম Android সঠিক নয়');
  const versionCode = normalizeVersionCode(spec.versionCode ?? 1);
  if (!versionCode) throw new Error('ভার্সন কোড সঠিক নয়');

  const perms = { ...DEFAULT_PERMISSIONS, ...(spec.permissions || {}) };
  const themeColor = normalizeHexColor(spec.themeColor, '#2563eb');
  const fullscreen = Boolean(spec.fullscreen);
  const pullToRefresh = Boolean(spec.pullToRefresh);

  const pkg = spec.packageName;
  const pkgPath = pkg.split('.').join('/');
  const files = new Map();
  const put = (path, content) => files.set(path, typeof content === 'string' ? ENC.encode(content) : content);

  put('settings.gradle', `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.PREFER_SETTINGS)
    repositories { google(); mavenCentral() }
}
rootProject.name = 'webapp'
include ':app'
`);

  put('build.gradle', `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`);

  put('gradle.properties', `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.nonTransitiveRClass=true
`);

  put('app/build.gradle', `plugins {
    id 'com.android.application'
}

def ksPath = System.getenv("KS_PATH")

android {
    namespace '${pkg}'
    compileSdk 34

    defaultConfig {
        applicationId '${pkg}'
        minSdk ${spec.minSdk}
        targetSdk 34
        versionCode ${versionCode}
        versionName '${spec.versionName}'
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    lint {
        abortOnError false
        checkReleaseBuilds false
    }

    signingConfigs {
        release {
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv('KS_PASS')
                keyAlias System.getenv('KS_ALIAS')
                keyPassword System.getenv('KS_KEY_PASS')
            }
        }
    }

    buildTypes {
        release {
            minifyEnabled false
            if (ksPath) {
                signingConfig signingConfigs.release
            }
        }
    }
}
`);

  const iconAttr = spec.icon ? '@mipmap/ic_launcher' : '@android:drawable/sym_def_app_icon';
  const manifestPerms = buildManifestPermissions(perms);

  put('app/src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
${manifestPerms}

    <application
        android:allowBackup="true"
        android:icon="${iconAttr}"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|smallestScreenSize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`);

  put('app/src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${xmlEscape(spec.appName)}</string>
</resources>
`);

  const startLiteral = spec.startUrl ?? 'file:///android_asset/www/index.html';
  put(`app/src/main/java/${pkgPath}/MainActivity.java`, `package ${pkg};

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String START_URL = ${javaString(startLiteral)};
    private static final String THEME_COLOR = ${javaString(themeColor)};
    private static final boolean FULLSCREEN = ${fullscreen};
    private static final boolean PULL_TO_REFRESH = ${pullToRefresh};
    private static final boolean ASK_NOTIF = ${Boolean(perms.notifications)};

    private static final int REQ_FILE = 1001;
    private static final int REQ_MEDIA = 1002;
    private static final int REQ_GEO = 1003;
    private static final int REQ_NOTIF = 1004;

    private WebView webView;
    private ProgressBar progressBar;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingMediaRequest;
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private float pullStartY = -1f;
    private boolean pullTriggered = false;

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyWindowStyle();

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);
        int barHeight = Math.max(4, Math.round(3 * getResources().getDisplayMetrics().density));
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, barHeight, Gravity.TOP);
        root.addView(progressBar, barParams);

        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(${Boolean(perms.location)});
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        if (START_URL.startsWith("file://")) {
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        }

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        if (PULL_TO_REFRESH) {
            webView.setOnTouchListener((v, ev) -> {
                int action = ev.getActionMasked();
                if (action == MotionEvent.ACTION_DOWN) {
                    pullStartY = webView.getScrollY() == 0 ? ev.getY() : -1f;
                    pullTriggered = false;
                } else if (action == MotionEvent.ACTION_MOVE && pullStartY >= 0 && !pullTriggered) {
                    if (webView.getScrollY() == 0 && (ev.getY() - pullStartY) > 180f) {
                        pullTriggered = true;
                        webView.reload();
                    }
                } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                    pullStartY = -1f;
                    pullTriggered = false;
                }
                return false;
            });
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("http".equals(scheme) || "https".equals(scheme) || "file".equals(scheme)
                        || "about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) {
                    return false;
                }
                if ("intent".equals(scheme)) {
                    try {
                        Intent intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                        if (intent != null && intent.resolveActivity(getPackageManager()) != null) {
                            startActivity(intent);
                            return true;
                        }
                        String fallback = intent != null ? intent.getStringExtra("browser_fallback_url") : null;
                        if (fallback != null && !fallback.isEmpty()) {
                            view.loadUrl(fallback);
                            return true;
                        }
                    } catch (Exception ignored) { }
                    return true;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= 23 && request != null && request.isForMainFrame()) {
                    String retry = "<!doctype html><html><head><meta charset='utf-8'>"
                            + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                            + "<style>body{font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f4f6fb;color:#0f172a;text-align:center;padding:24px}"
                            + "button{padding:12px 24px;border:0;border-radius:10px;background:" + THEME_COLOR + ";color:#fff;font-size:16px;font-weight:600;margin-top:14px}</style>"
                            + "</head><body><div><h2>Connection Error</h2><p>Please check your internet connection.</p>"
                            + "<button onclick=\\"location.href=" + ${javaString(javaString(startLiteral))} + "\\">Retry</button></div></body></html>";
                    view.loadDataWithBaseURL(null, retry, "text/html", "utf-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    if (progressBar.getVisibility() != View.VISIBLE) progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                }
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleMediaPermission(request));
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                handleGeoPermission(origin, callback);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (ActivityNotFoundException ignored) { }
            }
        });

        if (ASK_NOTIF && Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF);
            }
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @SuppressWarnings("deprecation")
    private void applyWindowStyle() {
        try {
            int color = Color.parseColor(THEME_COLOR);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(color);
            if (Build.VERSION.SDK_INT >= 23) {
                double lum = (0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)) / 255.0;
                View decor = getWindow().getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (lum > 0.65) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                decor.setSystemUiVisibility(flags);
            }
        } catch (Exception ignored) { }
        if (FULLSCREEN) {
            getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        }
    }

    private boolean hasPerm(String perm) {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    private void handleMediaPermission(PermissionRequest request) {
        if (Build.VERSION.SDK_INT < 23) {
            request.grant(request.getResources());
            return;
        }
        List<String> needed = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && !hasPerm(Manifest.permission.CAMERA)) {
                needed.add(Manifest.permission.CAMERA);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && !hasPerm(Manifest.permission.RECORD_AUDIO)) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        if (needed.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        if (pendingMediaRequest != null) pendingMediaRequest.deny();
        pendingMediaRequest = request;
        requestPermissions(needed.toArray(new String[0]), REQ_MEDIA);
    }

    private void handleGeoPermission(String origin, GeolocationPermissions.Callback callback) {
        if (hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) || hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            callback.invoke(origin, true, false);
            return;
        }
        pendingGeoOrigin = origin;
        pendingGeoCallback = callback;
        if (Build.VERSION.SDK_INT >= 23) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MEDIA && pendingMediaRequest != null) {
            boolean ok = grantResults.length > 0;
            for (int g : grantResults) {
                if (g != PackageManager.PERMISSION_GRANTED) { ok = false; break; }
            }
            if (ok) pendingMediaRequest.grant(pendingMediaRequest.getResources());
            else pendingMediaRequest.deny();
            pendingMediaRequest = null;
        } else if (requestCode == REQ_GEO && pendingGeoCallback != null) {
            boolean ok = false;
            for (int g : grantResults) {
                if (g == PackageManager.PERMISSION_GRANTED) { ok = true; break; }
            }
            pendingGeoCallback.invoke(pendingGeoOrigin, ok, false);
            pendingGeoOrigin = null;
            pendingGeoCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
`);

  if (spec.icon) {
    for (const d of DENSITIES) put(`app/src/main/res/mipmap-${d}/ic_launcher.png`, spec.icon);
  }

  for (const [path, content] of webFiles) {
    put(`app/src/main/assets/www/${path}`, content);
  }

  return files;
}
