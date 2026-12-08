# GHbuilder — Free Cloud Android APK & Play Store AAB Studio

**Convert any Website URL, HTML code, ZIP archive, or GitHub repository into a release-signed Android APK or Google Play `.aab` using your own private GitHub account — zero servers, zero upload limits, 100% open source.**

- **GitHub Repository:** https://github.com/gh-builder-android/GHbuilder
- **Official Android APK (Built with GHbuilder):** https://github.com/gh-builder-android/GHbuilder/releases
- **Architecture:** Static GitHub Pages Studio + GitHub Actions Cloud Compiler + Private GitHub Releases
- **Average Build Time:** ~5–10 minutes on GitHub Actions
- **Languages:** 20 world languages (English, Bengali, Spanish, Chinese, Hindi, Arabic with RTL, and 14 more)

---

## Key Features

- **Zero-Setup Private Workspace & Tokenless Demo Mode:**
  - Try the entire studio, Live HTML Editor, mobile phone preview, Play Store Readiness Audit, and Android Studio `.zip` source exporter right away via **Try Demo Workspace (No Token)**.
  - Connect once with a GitHub Classic Token (`repo` + `workflow` scopes). GHbuilder automatically provisions your private `ghbuilder-studio` repository and installs `.github/workflows/build-apk.yml`.
- **1-Click Open-Source `?repo=` Launch & README Badge:**
  - Deep-link straight into building any public repo with `?repo=owner/name` and generate ready-to-paste `Build with GHbuilder` Markdown/HTML badges from **Kit & Exports → Export & Audit**.
- **4 Universal Build Sources & 7 HTML Templates:**
  - **Website URL to APK:** Compiles any `https://` or `http://` site into a fast Android WebView app (`compileSdk 36`, predictive back, Android 15–16 edge-to-edge `WindowInsetsController`, custom status bar color, pull-to-refresh, fullscreen mode).
  - **Smart Link Routing (`external_browser` & Domain Allowlist):** Keeps your own host and comma-separated `allowedDomains` inside the WebView—even across initial server redirects or OAuth/CDN hops—while routing genuinely external links and `target="_blank"` popups cleanly to Chrome / system browser.
  - **HTML Studio + 7 Starter Templates:** Launch from **Bio Card**, **Small Business**, **Calculator / Utility**, **News Reader**, **Live Radio / Stream**, **Interactive Quiz**, or **Developer Portfolio**, test live in an isolated Blob iframe sandbox, and compile offline.
  - **Chunked ZIP to APK:** Large ZIPs split into chunks in the browser and reassemble safely inside GitHub Actions.
  - **Any GitHub Repo to APK:** Compiles native Android (Gradle/Kotlin/AGP up to 9.x / Gradle 9.3.1), Flutter, Capacitor/React/Vite, or static Web repositories.
- **Native Bottom Nav Vectors, Offline Cache & Pro Hooks:**
  - Crisp Material vector icons (`home`, `search`, `cart`, `user`, `news`, `star`) with **Classic** or **Floating Pill** bottom navigation.
  - **Smart Offline Cache (`cache_first`)**, **OTA Web Bundle JSON** updates, **Remote Notice / Maintenance JSON**, Biometric/PIN lock, and **Debug / Release** builds with optional **R8 shrink** and **CPU ABI splits**.
- **Developer Kit, Pre-Build Audit & Export:**
  - **GHBridge Pro JS SDK Playground** (`isNativeApp`, `vibrate`, `toast`, `share`, `notify`, `openExternal`, `setStatusBarColor`, `isOnline`, `torch`, `batteryLevel`).
  - **Pre-Build Readiness Audit**, auto-generated `assetlinks.json`, `app-ads.txt`, Privacy Policy, `512×512` icon & `1024×500` feature PNGs, QR phone install, and **1-click Android Studio `.zip` / `.json` export**.
  - **15-Day Safe Archive:** Deleting a project moves it safely to Archive for 15 days before auto-purge, with 1-click Restore.

---

## Use GHbuilder in Any Repository (`action.yml`)

Add GHbuilder directly to your own GitHub Actions workflow using the root composite action:

```yaml
jobs:
  android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: gh-builder-android/GHbuilder@v1
        with:
          app_name: "My Web App"
          package_name: "com.example.webapp"
          web_dir: "dist"
          output_format: "apk"
          build_variant: "release"
```

---

## Quick Start (Studio Web App)

1. Open the GHbuilder studio and click **Try Demo Workspace** or sign in with a **GitHub Classic Token** (`repo` + `workflow` scopes).
2. Pick **Website**, **HTML code**, **ZIP file**, or **GitHub repo**, tune your icon, splash screen, WebView rules, and permissions while previewing live.
3. Run **Store Check** for pre-build validation, then click **Build Signed APK** (or **Download Android Studio Project (.zip)**).
4. Wait ~5–10 minutes for live Actions progress in **History**, then install via QR code or download your APK / Play Store `.aab` and `.jks` signing backup.

For manual fork & setup instructions, see [docs/SETUP.md](docs/SETUP.md).

---

## GHBridge JS SDK Reference

When **Enable `window.GHBridge` JS API** is active, pages inside your WebView can call:

| Method | Purpose |
| --- | --- |
| `GHBridge.isNativeApp()` | Returns `true` inside GHbuilder WebView |
| `GHBridge.toast(msg)` | Show native Android toast message |
| `GHBridge.vibrate(ms)` | Trigger haptic vibration (default `40ms`) |
| `GHBridge.share(title, url)` | Open native Android Share sheet |
| `GHBridge.openExternal(url)` | Open a URL in the device's default browser |
| `GHBridge.notify(title, body)` | Post a local Android notification (checks permission on Android 13+) |
| `GHBridge.setStatusBarColor(hex)` | Dynamically update Android status bar color |
| `GHBridge.isOnline()` | Check device network connectivity |
| `GHBridge.batteryLevel()` | Read battery percentage (`0–100`) |
| `GHBridge.torch(on)` | Toggle camera flashlight (`true` / `false`) |
| `GHBridge.versionName()` / `appVersion()` | Read compiled app version name |

---

## Security & Privacy

- Your GitHub token never leaves your browser except to call `https://api.github.com` directly.
- Strict Content Security Policy (`default-src 'self'; frame-src blob:`) isolates live previews and blocks external scripts or tracking.
- Archive unpacking rejects path traversal and unsafe symlinks before compiling.

## Development & Tests

```bash
npm run lint    # Verify JS module syntax across studio & server files
npm test        # Run all unit tests (Node.js 22+)
npm start       # Serve locally on http://0.0.0.0:3000
```

## License

MIT — see [LICENSE](LICENSE).
