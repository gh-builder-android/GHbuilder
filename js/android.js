/**
 * Android WebView project generator (Web2APK-Pro).
 * Supports live URLs, offline HTML/ZIP bundles, configurable permissions, splash screen,
 * native bottom navigation bar, DownloadManager, exit confirmation, orientation lock,
 * pinch-zoom, external-link policy, custom CSS/JS injection, deep linking, GHBridge JS API,
 * optional PIN/biometric app lock, optional update checker, optional Google AdMob & Firebase Push.
 */
import {
  ADMOB_APP_RE,
  ADMOB_UNIT_RE,
  ALLOWED_MIN_SDK,
  DEFAULT_PERMISSIONS,
  VERSION_RE,
  normalizeBottomTabs,
  normalizeDeepLinkHost,
  normalizeDeepLinkScheme,
  normalizeHexColor,
  normalizeOrientation,
  normalizeVersionCode,
} from './validate.js?v=13';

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
  return JSON.stringify(String(value ?? ''));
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

function buildBottomNavCode(tabs) {
  if (!tabs.length) {
    return { addHelper: '' };
  }
  const rows = tabs
    .map(
      (t) =>
        `        navItems.add(new String[]{${javaString(t.label)}, ${javaString(t.url)}, ${javaString(t.icon)}});`,
    )
    .join('\n');
  return {
    addHelper: rows,
  };
}

/**
 * @param {object} spec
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
  const splashEnabled = spec.splashEnabled !== false;
  const splashBg = normalizeHexColor(spec.splashBgColor || themeColor, themeColor);
  const fullscreen = Boolean(spec.fullscreen);
  const pullToRefresh = Boolean(spec.pullToRefresh);
  const pinchZoom = spec.pinchZoom !== false;
  const exitConfirm = spec.exitConfirm !== false;
  const openExternal = spec.externalLinks === 'external_browser';
  const orientation = normalizeOrientation(spec.orientation);
  const bridgeEnabled = spec.bridgeEnabled !== false;
  const appLock = spec.appLock === 'biometric' ? 'biometric' : 'none';
  const customCss = String(spec.customCss || '').slice(0, 16000);
  const customJs = String(spec.customJs || '').slice(0, 16000);
  const offlineMessage = String(spec.offlineMessage || '').trim().slice(0, 200) || 'Please check your internet connection and tap Retry.';
  const updateFeedUrl = String(spec.updateFeedUrl || '').trim().slice(0, 512);
  const deepScheme = normalizeDeepLinkScheme(spec.deepLinkScheme);
  const deepHost = normalizeDeepLinkHost(spec.deepLinkHost);
  const bottomTabs = normalizeBottomTabs(spec.bottomNav);
  const r8Shrink = Boolean(spec.r8Shrink);
  const cleanUserAgent = Boolean(spec.cleanUserAgent);

  const admobAppId = ADMOB_APP_RE.test(String(spec.admobAppId || '').trim())
    ? String(spec.admobAppId).trim()
    : '';
  const admobBannerId = admobAppId && ADMOB_UNIT_RE.test(String(spec.admobBannerId || '').trim())
    ? String(spec.admobBannerId).trim()
    : '';
  const admobInterstitialId = admobAppId && ADMOB_UNIT_RE.test(String(spec.admobInterstitialId || '').trim())
    ? String(spec.admobInterstitialId).trim()
    : '';

  const hasFirebase = Boolean(spec.firebaseGoogleServicesJson);
  const effectiveMinSdk = (admobAppId || hasFirebase) && spec.minSdk < 23 ? 23 : spec.minSdk;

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

  const rootPlugins = [
    `    id 'com.android.application' version '8.9.1' apply false`,
    hasFirebase ? `    id 'com.google.gms.google-services' version '4.4.2' apply false` : null,
  ].filter(Boolean).join('\n');

  put('build.gradle', `plugins {
${rootPlugins}
}
`);

  put('gradle.properties', `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.nonTransitiveRClass=true
`);

  const appPlugins = [
    `    id 'com.android.application'`,
    hasFirebase ? `    id 'com.google.gms.google-services'` : null,
  ].filter(Boolean).join('\n');

  const deps = [];
  if (admobAppId) {
    deps.push(`    implementation 'com.google.android.gms:play-services-ads:23.6.0'`);
  }
  if (hasFirebase) {
    deps.push(`    implementation 'com.google.firebase:firebase-messaging:24.1.0'`);
  }

  put('app/build.gradle', `plugins {
${appPlugins}
}

def ksPath = System.getenv("KS_PATH")

android {
    namespace '${pkg}'
    compileSdk 36

    defaultConfig {
        applicationId '${pkg}'
        minSdk ${effectiveMinSdk}
        targetSdk 36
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
            minifyEnabled ${r8Shrink}
            ${r8Shrink ? `shrinkResources true\n            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'` : ''}
            if (ksPath) {
                signingConfig signingConfigs.release
            }
        }
    }
}
${deps.length ? `\ndependencies {\n${deps.join('\n')}\n}\n` : ''}`);

  if (r8Shrink) {
    put('app/proguard-rules.pro', `-keepattributes *Annotation*,Signature,InnerClasses
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class ${pkg}.MainActivity$GHBridge { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.google.firebase.**
`);
  }

  const iconAttr = spec.icon ? '@mipmap/ic_launcher' : '@android:drawable/sym_def_app_icon';
  const manifestPerms = buildManifestPermissions(perms);

  let deepLinkFilters = '';
  if (deepScheme || deepHost) {
    const schemeAttr = deepScheme ? `\n                <data android:scheme="${xmlEscape(deepScheme)}" />` : '';
    const hostFilters = deepHost
      ? `\n            <intent-filter android:autoVerify="true">\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data android:scheme="https" android:host="${xmlEscape(deepHost)}" />\n                <data android:scheme="http" android:host="${xmlEscape(deepHost)}" />\n            </intent-filter>`
      : '';
    const customSchemeFilter = deepScheme
      ? `\n            <intent-filter>\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />${schemeAttr}\n            </intent-filter>`
      : '';
    deepLinkFilters = customSchemeFilter + hostFilters;
  }

  const admobMeta = admobAppId
    ? `\n        <meta-data\n            android:name="com.google.android.gms.ads.APPLICATION_ID"\n            android:value="${xmlEscape(admobAppId)}" />`
    : '';

  const fcmServiceDecl = hasFirebase
    ? `\n        <service\n            android:name=".GHFirebaseService"\n            android:exported="false">\n            <intent-filter>\n                <action android:name="com.google.firebase.MESSAGING_EVENT" />\n            </intent-filter>\n        </service>`
    : '';

  const orientationAttr =
    orientation === 'portrait'
      ? `\n            android:screenOrientation="portrait"`
      : orientation === 'landscape'
        ? `\n            android:screenOrientation="landscape"`
        : '';

  put('app/src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
${manifestPerms}

    <application
        android:allowBackup="true"
        android:icon="${iconAttr}"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar">${admobMeta}
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"${orientationAttr}
            android:windowSoftInputMode="adjustResize"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|smallestScreenSize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>${deepLinkFilters}
        </activity>${fcmServiceDecl}
    </application>
</manifest>
`);

  put('app/src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${xmlEscape(spec.appName)}</string>
</resources>
`);

  if (hasFirebase) {
    put('app/google-services.json', spec.firebaseGoogleServicesJson);
    put(`app/src/main/java/${pkgPath}/GHFirebaseService.java`, `package ${pkg};

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.app.Notification;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class GHFirebaseService extends FirebaseMessagingService {
    private static final String CHANNEL_ID = "ghbuilder_push";

    @Override
    public void onMessageReceived(RemoteMessage message) {
        String title = getString(R.string.app_name);
        String body = "";
        if (message.getNotification() != null) {
            if (message.getNotification().getTitle() != null) title = message.getNotification().getTitle();
            if (message.getNotification().getBody() != null) body = message.getNotification().getBody();
        } else if (message.getData().containsKey("body")) {
            body = message.getData().get("body");
            if (message.getData().containsKey("title")) title = message.getData().get("title");
        }
        if (body == null || body.isEmpty()) return;

        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Push Notifications", NotificationManager.IMPORTANCE_HIGH);
            nm.createNotificationChannel(ch);
        }
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 0, intent, flags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setContentTitle(title)
                .setContentText(body)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setAutoCancel(true)
                .setContentIntent(pi);
        nm.notify((int) (System.currentTimeMillis() & 0xfffffff), builder.build());
    }
}
`);
  }

  const startLiteral = spec.startUrl ?? 'file:///android_asset/www/index.html';
  const navHelper = buildBottomNavCode(bottomTabs);
  const startHost = (() => {
    try { return startLiteral.startsWith('http') ? new URL(startLiteral).hostname : ''; } catch { return ''; }
  })();

  put(`app/src/main/java/${pkgPath}/MainActivity.java`, `package ${pkg};

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.lang.reflect.Method;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String APP_NAME = ${javaString(spec.appName)};
    private static final String START_URL = ${javaString(startLiteral)};
    private static final String START_HOST = ${javaString(startHost)};
    private static final String THEME_COLOR = ${javaString(themeColor)};
    private static final String SPLASH_BG = ${javaString(splashBg)};
    private static final boolean SPLASH_ENABLED = ${splashEnabled};
    private static final boolean FULLSCREEN = ${fullscreen};
    private static final boolean PULL_TO_REFRESH = ${pullToRefresh};
    private static final boolean PINCH_ZOOM = ${pinchZoom};
    private static final boolean EXIT_CONFIRM = ${exitConfirm};
    private static final boolean OPEN_EXTERNAL = ${openExternal};
    private static final boolean ASK_NOTIF = ${Boolean(perms.notifications)};
    private static final boolean BRIDGE_ENABLED = ${bridgeEnabled};
    private static final boolean APP_LOCK_BIO = ${appLock === 'biometric'};
    private static final int CURRENT_VERSION_CODE = ${versionCode};
    private static final String UPDATE_FEED_URL = ${javaString(updateFeedUrl)};
    private static final String OFFLINE_MESSAGE = ${javaString(offlineMessage)};
    private static final String CUSTOM_CSS = ${javaString(customCss)};
    private static final String CUSTOM_JS = ${javaString(customJs)};
    private static final String ADMOB_APP_ID = ${javaString(admobAppId)};
    private static final String ADMOB_BANNER_ID = ${javaString(admobBannerId)};
    private static final String ADMOB_INTER_ID = ${javaString(admobInterstitialId)};

    private static final int REQ_FILE = 1001;
    private static final int REQ_MEDIA = 1002;
    private static final int REQ_GEO = 1003;
    private static final int REQ_NOTIF = 1004;
    private static final int REQ_LOCK = 1005;

    private WebView webView;
    private ProgressBar progressBar;
    private View splashOverlay;
    private FrameLayout adBannerContainer;
    private LinearLayout bottomNavBar;
    private boolean appUnlocked = !APP_LOCK_BIO;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingMediaRequest;
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private float pullStartY = -1f;
    private boolean pullTriggered = false;
    private final List<TextView> navTabViews = new ArrayList<>();
    private final List<String[]> navItems = new ArrayList<>();

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyWindowStyle();

        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);

        FrameLayout stage = new FrameLayout(this);
        webView = new WebView(this);
        stage.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);
        int barHeight = Math.max(4, Math.round(3 * getResources().getDisplayMetrics().density));
        stage.addView(progressBar, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, barHeight, Gravity.TOP));

        if (SPLASH_ENABLED) {
            splashOverlay = buildSplashOverlay();
            stage.addView(splashOverlay, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT));
        }

        shell.addView(stage, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        if (!ADMOB_BANNER_ID.isEmpty()) {
            adBannerContainer = new FrameLayout(this);
            adBannerContainer.setBackgroundColor(Color.parseColor("#0f172a"));
            shell.addView(adBannerContainer, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT));
        }

${navHelper.addHelper}
        if (navItems.size() >= 2) {
            bottomNavBar = buildBottomNavBar();
            shell.addView(bottomNavBar, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT));
        }

        setContentView(shell);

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
        settings.setBuiltInZoomControls(PINCH_ZOOM);
        settings.setSupportZoom(PINCH_ZOOM);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        if (START_URL.startsWith("file://")) {
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        }
        ${cleanUserAgent ? `String defaultUa = settings.getUserAgentString();
        if (defaultUa != null) {
            settings.setUserAgentString(defaultUa.replace("; wv)", ")").replace("; wv", ""));
        }` : ''}

        if (BRIDGE_ENABLED) {
            webView.addJavascriptInterface(new GHBridge(), "GHBridge");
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
                    if (OPEN_EXTERNAL && ("http".equals(scheme) || "https".equals(scheme)) && !START_HOST.isEmpty()) {
                        String reqHost = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                        if (!reqHost.isEmpty() && !reqHost.equalsIgnoreCase(START_HOST) && !reqHost.endsWith("." + START_HOST)) {
                            try {
                                startActivity(new Intent(Intent.ACTION_VIEW, uri));
                                return true;
                            } catch (ActivityNotFoundException ignored) { }
                        }
                    }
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
            public void onPageFinished(WebView view, String url) {
                dismissSplash();
                if (!CUSTOM_CSS.isEmpty()) {
                    String cssJs = "(function(){var s=document.getElementById('ghb-css');if(!s){s=document.createElement('style');s.id='ghb-css';document.head.appendChild(s);}s.textContent=" + ${javaString(javaString(customCss))} + ";})();";
                    view.evaluateJavascript(cssJs, null);
                }
                if (!CUSTOM_JS.isEmpty()) {
                    view.evaluateJavascript(CUSTOM_JS, null);
                }
                updateActiveTabHighlight(url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (Build.VERSION.SDK_INT >= 23 && request != null && request.isForMainFrame()) {
                    dismissSplash();
                    String retry = "<!doctype html><html><head><meta charset='utf-8'>"
                            + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                            + "<style>body{font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f4f6fb;color:#0f172a;text-align:center;padding:24px}"
                            + ".card{max-width:340px;background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 28px rgba(15,23,42,.08)}"
                            + "button{padding:12px 24px;border:0;border-radius:10px;background:" + THEME_COLOR + ";color:#fff;font-size:16px;font-weight:600;margin-top:14px;width:100%}</style>"
                            + "</head><body><div class='card'><h2>" + escapeHtml(APP_NAME) + "</h2><p>" + escapeHtml(OFFLINE_MESSAGE) + "</p>"
                            + "<button onclick=\\"location.href=" + ${javaString(xmlEscape(javaString(startLiteral)))} + "\\">Retry</button></div></body></html>";
                    view.loadDataWithBaseURL(null, retry, "text/html", "utf-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress >= 85) dismissSplash();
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
                    if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                        DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                        if (dm != null) {
                            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                            if (mimetype != null) req.setMimeType(mimetype);
                            req.addRequestHeader("User-Agent", userAgent);
                            String fname = URLUtil.guessFileName(url, contentDisposition, mimetype);
                            req.setTitle(fname);
                            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fname);
                            dm.enqueue(req);
                            Toast.makeText(MainActivity.this, "Downloading " + fname, Toast.LENGTH_SHORT).show();
                            return;
                        }
                    }
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (ActivityNotFoundException ignored) { }
                }
            }
        });

        if (ASK_NOTIF && Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF);
            }
        }

        if (!ADMOB_APP_ID.isEmpty()) {
            initAdMobOptional();
        }
        if (!UPDATE_FEED_URL.isEmpty()) {
            checkForAppUpdate();
        }

        String deepUrl = extractLaunchUrl(getIntent());
        if (APP_LOCK_BIO && !appUnlocked) {
            promptDeviceUnlock(savedInstanceState, deepUrl);
        } else if (savedInstanceState != null && deepUrl == null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(deepUrl != null ? deepUrl : START_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String deepUrl = extractLaunchUrl(intent);
        if (deepUrl != null && webView != null && appUnlocked) {
            webView.loadUrl(deepUrl);
        }
    }

    private String extractLaunchUrl(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
        Uri data = intent.getData();
        if (data == null) return null;
        String s = data.toString();
        return (s.startsWith("http://") || s.startsWith("https://")) ? s : null;
    }

    private View buildSplashOverlay() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        try {
            box.setBackgroundColor(Color.parseColor(SPLASH_BG));
        } catch (Exception e) {
            box.setBackgroundColor(Color.parseColor("#2563eb"));
        }
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);

        ImageView logo = new ImageView(this);
        int iconRes = getApplicationInfo().icon;
        if (iconRes != 0) logo.setImageResource(iconRes);
        int iconSize = Math.round(88 * getResources().getDisplayMetrics().density);
        box.addView(logo, new LinearLayout.LayoutParams(iconSize, iconSize));

        TextView title = new TextView(this);
        title.setText(APP_NAME);
        title.setTextSize(20f);
        title.setTypeface(null, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        title.setTextColor(isLightColor(SPLASH_BG) ? Color.parseColor("#0f172a") : Color.WHITE);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tp.topMargin = Math.round(14 * getResources().getDisplayMetrics().density);
        box.addView(title, tp);
        return box;
    }

    private void dismissSplash() {
        if (splashOverlay == null || splashOverlay.getVisibility() == View.GONE) return;
        splashOverlay.animate().alpha(0f).setDuration(220).withEndAction(() -> splashOverlay.setVisibility(View.GONE)).start();
    }

    private LinearLayout buildBottomNavBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackgroundColor(Color.parseColor("#ffffff"));
        bar.setElevation(8f);
        float d = getResources().getDisplayMetrics().density;
        int padV = Math.round(10 * d);
        for (int i = 0; i < navItems.size(); i++) {
            final String[] item = navItems.get(i);
            TextView tv = new TextView(this);
            tv.setText(item[0]);
            tv.setGravity(Gravity.CENTER);
            tv.setMaxLines(1);
            tv.setEllipsize(TextUtils.TruncateAt.END);
            tv.setTextSize(13f);
            tv.setTypeface(null, Typeface.BOLD);
            tv.setPadding(Math.round(6 * d), padV, Math.round(6 * d), padV);
            tv.setTextColor(i == 0 ? parseSafeColor(THEME_COLOR, Color.BLUE) : Color.parseColor("#64748b"));
            tv.setOnClickListener(v -> {
                String target = item[1];
                if (target != null && !target.isEmpty()) {
                    if (!target.contains("://") && START_URL.startsWith("http")) {
                        try {
                            URL base = new URL(START_URL);
                            target = new URL(base, target).toString();
                        } catch (Exception ignored) { }
                    }
                    webView.loadUrl(target);
                }
            });
            navTabViews.add(tv);
            bar.addView(tv, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        }
        return bar;
    }

    private void updateActiveTabHighlight(String url) {
        if (url == null || navTabViews.isEmpty()) return;
        int active = parseSafeColor(THEME_COLOR, Color.BLUE);
        int muted = Color.parseColor("#64748b");
        for (int i = 0; i < navItems.size(); i++) {
            String target = navItems.get(i)[1];
            boolean match = target != null && !target.isEmpty() && url.contains(target);
            navTabViews.get(i).setTextColor(match ? active : muted);
        }
    }

    private void promptDeviceUnlock(Bundle savedInstanceState, String deepUrl) {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km == null || !km.isKeyguardSecure()) {
            appUnlocked = true;
            if (savedInstanceState != null && deepUrl == null) webView.restoreState(savedInstanceState);
            else webView.loadUrl(deepUrl != null ? deepUrl : START_URL);
            return;
        }
        Intent intent = km.createConfirmDeviceCredentialIntent(APP_NAME, "Unlock to continue");
        if (intent != null) {
            try {
                startActivityForResult(intent, REQ_LOCK);
                return;
            } catch (Exception ignored) { }
        }
        appUnlocked = true;
        webView.loadUrl(deepUrl != null ? deepUrl : START_URL);
    }

    private void initAdMobOptional() {
        try {
            Class<?> adsCls = Class.forName("com.google.android.gms.ads.MobileAds");
            Method initM = adsCls.getMethod("initialize", Context.class);
            initM.invoke(null, this);

            if (!ADMOB_BANNER_ID.isEmpty() && adBannerContainer != null) {
                Class<?> adViewCls = Class.forName("com.google.android.gms.ads.AdView");
                Class<?> adSizeCls = Class.forName("com.google.android.gms.ads.AdSize");
                Class<?> adReqCls = Class.forName("com.google.android.gms.ads.AdRequest");
                Class<?> adReqBuilderCls = Class.forName("com.google.android.gms.ads.AdRequest$Builder");
                View adView = (View) adViewCls.getConstructor(Context.class).newInstance(this);
                adViewCls.getMethod("setAdUnitId", String.class).invoke(adView, ADMOB_BANNER_ID);
                Object bannerSize = adSizeCls.getField("BANNER").get(null);
                adViewCls.getMethod("setAdSize", adSizeCls).invoke(adView, bannerSize);
                Object builder = adReqBuilderCls.getConstructor().newInstance();
                Object req = adReqBuilderCls.getMethod("build").invoke(builder);
                adBannerContainer.addView(adView, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                adViewCls.getMethod("loadAd", adReqCls).invoke(adView, req);
            }
        } catch (Throwable ignored) { }
    }

    private void checkForAppUpdate() {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(UPDATE_FEED_URL).openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("Accept", "application/json");
                if (conn.getResponseCode() != 200) return;
                BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                JSONObject json = new JSONObject(sb.toString());
                int remoteCode = json.optInt("versionCode", 0);
                String dlUrl = json.optString("apkUrl", json.optString("html_url", ""));
                if (remoteCode > CURRENT_VERSION_CODE && !dlUrl.isEmpty()) {
                    runOnUiThread(() -> {
                        if (isFinishing()) return;
                        new AlertDialog.Builder(MainActivity.this)
                                .setTitle("Update Available")
                                .setMessage(APP_NAME + " has a newer version available.")
                                .setPositiveButton("Update", (d, w) -> {
                                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(dlUrl))); }
                                    catch (Exception ignored) { }
                                })
                                .setNegativeButton("Later", null)
                                .show();
                    });
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private class GHBridge {
        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg != null ? msg : "", Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            int dur = Math.max(10, Math.min(2000, ms));
            try {
                Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v == null) return;
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(dur);
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void share(String title, String text, String url) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                if (title != null && !title.isEmpty()) i.putExtra(Intent.EXTRA_SUBJECT, title);
                String body = (text != null ? text : "") + (url != null && !url.isEmpty() ? "\\n" + url : "");
                i.putExtra(Intent.EXTRA_TEXT, body.trim());
                try { startActivity(Intent.createChooser(i, title != null ? title : APP_NAME)); }
                catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null && text != null) {
                    cm.setPrimaryClip(ClipData.newPlainText(APP_NAME, text));
                }
            });
        }

        @JavascriptInterface
        public String deviceInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("appName", APP_NAME);
                o.put("packageName", getPackageName());
                o.put("versionCode", CURRENT_VERSION_CODE);
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("model", Build.MODEL);
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }

    private static boolean isLightColor(String hex) {
        try {
            int color = Color.parseColor(hex);
            double lum = (0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color)) / 255.0;
            return lum > 0.65;
        } catch (Exception e) {
            return false;
        }
    }

    private static int parseSafeColor(String hex, int fallback) {
        try { return Color.parseColor(hex); } catch (Exception e) { return fallback; }
    }

    private static String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    @SuppressWarnings("deprecation")
    private void applyWindowStyle() {
        try {
            int color = Color.parseColor(THEME_COLOR);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(color);
            if (Build.VERSION.SDK_INT >= 23) {
                View decor = getWindow().getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (isLightColor(THEME_COLOR)) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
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
        } else if (requestCode == REQ_LOCK) {
            if (resultCode == RESULT_OK) {
                appUnlocked = true;
                String deepUrl = extractLaunchUrl(getIntent());
                webView.loadUrl(deepUrl != null ? deepUrl : START_URL);
            } else {
                finish();
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else if (EXIT_CONFIRM) {
            new AlertDialog.Builder(this)
                    .setTitle(APP_NAME)
                    .setMessage("Do you want to exit the app?")
                    .setPositiveButton("Exit", (d, w) -> finish())
                    .setNegativeButton("Stay", null)
                    .show();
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
