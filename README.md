<h1 align="center">GHbuilder</h1>

<p align="center">
  <b>Turn any website, HTML project, ZIP archive, or GitHub repository into a signed Android APK or Google Play AAB.</b><br>
  Free, open source, and powered entirely by your own GitHub Actions.
</p>

<p align="center">
  <a href="https://github.com/marketplace/actions/ghbuilder-android-build-action"><img src="https://img.shields.io/badge/GitHub%20Marketplace-GHbuilder-2088FF?logo=github" alt="GitHub Marketplace"></a>
  <a href="https://gh-builder-android.github.io/GHbuilder/"><img src="https://img.shields.io/badge/Studio-Live-brightgreen" alt="Live Studio"></a>
  <a href="https://github.com/gh-builder-android/GHbuilder/releases"><img src="https://img.shields.io/github/v/release/gh-builder-android/GHbuilder?color=blue" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white" alt="Android">
  <img src="https://img.shields.io/badge/Languages-20-orange" alt="20 languages">
</p>

<p align="center">
  <a href="https://gh-builder-android.github.io/GHbuilder/"><b>Live Studio</b></a> &nbsp;•&nbsp;
  <a href="https://github.com/marketplace/actions/ghbuilder-android-build-action"><b>Marketplace</b></a> &nbsp;•&nbsp;
  <a href="https://github.com/gh-builder-android/GHbuilder/releases"><b>Releases</b></a> &nbsp;•&nbsp;
  <a href="#quick-start"><b>Quick Start</b></a>
</p>

---

## Screenshots

<p align="center">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_1.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_2.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_3.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_4.jpg" width="220">
</p>

<p align="center">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_5.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_6.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_7.jpg" width="220">
  <img src="https://gh-builder-android.github.io/GHbuilder/Screenshot/Screenshot_8.jpg" width="220">
</p>

---

## Why GHbuilder?

- **Free:** No servers and no hidden costs. Builds run on GitHub Actions.
- **Private:** Builds run in your own GitHub account, and your token is never sent to third-party servers.
- **Fast:** A typical build finishes in about 5 to 10 minutes.
- **Multilingual:** The interface supports 20 languages, including English, Bengali, Hindi, Spanish, Chinese, and Arabic with right-to-left layout.
- **Open source:** Released under the MIT License.

---

## Features

### Build sources
- **Website to APK:** Convert any `https://` or `http://` site into a WebView-based Android app.
- **HTML to APK:** Write or paste HTML directly and build an app from it.
- **ZIP to APK:** Upload large archives, which are split into chunks and reassembled safely during the build.
- **GitHub repository to APK:** Build native Android (Gradle/Kotlin), Flutter, Capacitor, React, Vite, or static web repositories.

### Navigation and behavior
- **Smart link routing:** Keeps your own domain inside the app and opens external links in the system browser.
- **Domain allowlist:** Define which domains stay inside the WebView.
- **Pull-to-refresh** and **fullscreen mode**.
- **Offline caching** with `cache_first` strategy and over-the-air web bundle updates.

### Design
- **Seven starter templates:** Bio Card, Small Business, Calculator, News Reader, Live Radio, Interactive Quiz, and Developer Portfolio.
- **Native bottom navigation:** Classic or floating pill style with Material icons.
- **Customization:** Custom status bar color and Android 15 to 16 edge-to-edge support.

### Build and release
- **Signed releases:** Sign builds with your own keystore.
- **APK and AAB output:** Produce installable APKs or Play Store bundles.
- **Pre-build audit:** Checks `assetlinks.json`, `app-ads.txt`, privacy policy, and icon and feature image requirements.
- **Android Studio export:** Download your project as a `.zip` or `.json` file.
- **Safe archive:** Deleted projects stay recoverable for 15 days.

### GHBridge JavaScript API
Call native Android features from your web pages when the bridge is enabled:

| Method | Description |
|---|---|
| `GHBridge.isNativeApp()` | Returns `true` inside a GHbuilder app |
| `GHBridge.toast(message)` | Shows a native Android toast |
| `GHBridge.vibrate(ms)` | Triggers haptic feedback |
| `GHBridge.share(title, url)` | Opens the native share sheet |
| `GHBridge.openExternal(url)` | Opens a URL in the default browser |
| `GHBridge.notify(title, body)` | Posts a local notification |
| `GHBridge.setStatusBarColor(hex)` | Changes the status bar color |
| `GHBridge.isOnline()` | Checks network connectivity |
| `GHBridge.batteryLevel()` | Returns battery level from 0 to 100 |
| `GHBridge.torch(on)` | Turns the flashlight on or off |

---

## Quick Start

### Option 1: Use the Studio (no coding required)

1. Open the [Live Studio](https://gh-builder-android.github.io/GHbuilder/).
2. Select **Try Demo Workspace**, or sign in with a GitHub Classic Token that has the `repo` and `workflow` scopes.
3. Choose a source: website, HTML, ZIP, or GitHub repository.
4. Configure the icon, splash screen, and WebView settings.
5. Run **Store Check**, then select **Build Signed APK**.
6. Track progress in **History**, then install through the QR code or download the APK or AAB.

### Option 2: Use as a GitHub Action

Add GHbuilder to your own workflow:

```yaml
name: Build Android App

on:
  workflow_dispatch:
  push:
    branches: [main]

jobs:
  android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: gh-builder-android/GHbuilder@v1.0.0
        with:
          app_name: "My Web App"
          package_name: "com.example.webapp"
          web_dir: "dist"
          output_format: "apk"
          build_variant: "release"
```

> **Note:** `web_dir` is the folder that contains your `index.html`. `output_format` accepts `apk` or `aab`.

---

## Inputs

| Input | Description | Example |
|---|---|---|
| `app_name` | Display name of the app | `My Web App` |
| `package_name` | Android package identifier | `com.example.webapp` |
| `web_dir` | Folder containing the web files | `dist` |
| `output_format` | `apk` or `aab` | `apk` |
| `build_variant` | `debug` or `release` | `release` |

---

## Development

```bash
npm run lint    # Validate JavaScript module syntax
npm test        # Run unit tests (requires Node.js 22+)
npm start       # Serve locally at http://0.0.0.0:3000
```

For full setup instructions, see [docs/SETUP.md](docs/SETUP.md).

---

## Security and Privacy

- Your GitHub token is sent only to `api.github.com`.
- A strict Content Security Policy isolates live previews and blocks external scripts and trackers.
- ZIP archives are checked for path traversal and unsafe symlinks before they are processed.

---

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes and open a pull request.

To report a bug or request a feature, open an [issue](https://github.com/gh-builder-android/GHbuilder/issues).

---

## License

This project is licensed under the [MIT License](LICENSE).

---

<p align="center">
  Built by <a href="https://github.com/gh-builder-android">gh-builder-android</a><br>
  If GHbuilder helps you, please consider giving the repository a star.
</p>
