# GHbuilder — Free Cloud Android APK Builder on GitHub

**Convert any Website URL, HTML code, ZIP archive, or GitHub repository into a release-signed Android APK using your own private GitHub account — zero servers, zero upload limits, 100% open source.**

- **GitHub Repository:** https://github.com/gh-builder-android/GHbuilder
- **Official Android APK (Built with GHbuilder):** https://github.com/gh-builder-android/GHbuilder/releases
- **Architecture:** Static GitHub Pages web panel + GitHub Actions cloud compiler + Private GitHub Releases
- **Average Build Time:** ~5–10 minutes on GitHub Actions
- **Languages:** 20 world languages (English default, Bengali, Spanish, Chinese, Hindi, Arabic, and 14 more with RTL support)

---

## Key Features

- **Zero-Setup Private Workspace:** Connect once with a GitHub Classic Token (`repo` + `workflow` scopes). GHbuilder automatically creates your private `ghbuilder-studio` repository and installs `.github/workflows/build-apk.yml`.
- **4 Universal Build Sources:**
  - **Website URL to APK:** Compiles any `https://` or `http://` site into a fast Android WebView app with custom status bar color, pull-to-refresh, fullscreen mode, and offline retry page.
  - **HTML to APK:** Turn self-contained HTML/CSS/JS code into an offline Android APK.
  - **Chunked ZIP to APK (No Size Limits):** Large media/ZIP files are automatically split into chunks in the browser and reassembled cleanly inside GitHub Actions.
  - **Any GitHub Repo to APK:** Compiles native Android (Gradle/Kotlin/AGP up to 9.x / Gradle 9.3.1 / compileSdk 36), Flutter, Capacitor/React/Vite, or static Web repositories (root or subfolder).
- **Selectable Android Permissions:** Internet, Camera, Microphone, GPS Location, Storage/Files, and Android 13+ Notifications.
- **Persistent Release Signing & Keystore Export:** Automatically creates and saves a dedicated release keystore per package in `.ghbuilder/keys/` inside your private repo (or upload your own `.jks`/`.keystore`). Re-build from **My Apps** with one click to bump `versionCode`, or export your `.jks` keystore and credentials anytime via the Keystore button.
- **Clean Workspace After Build:** Temporary source files are removed automatically after publishing the signed APK to GitHub Releases.

---

## Quick Start (User Guide)

1. Open the GHbuilder web panel (or deploy this repository via **GitHub Pages**).
2. Click **Create GitHub Classic Token** (`repo` + `workflow` scopes pre-selected) and paste your token.
3. GHbuilder automatically creates your private `ghbuilder-studio` repository and sets up the Android build workflow.
4. Choose **Website**, **HTML code**, **ZIP file**, or **GitHub repo**, configure app details and permissions, and click **Build Signed APK**.
5. Wait **5–10 minutes** while GitHub Actions compiles and signs your APK, then download it directly from **History** or **My Apps**.

For manual fork & setup instructions, see [docs/SETUP.md](docs/SETUP.md).

---

## Frequently Asked Questions (FAQ)

### How long does an APK build take?
Each cloud APK build runs on GitHub Actions and typically finishes in **5 to 10 minutes**, depending on project type (WebView, Flutter, or Native Gradle).

### What minimum and target Android SDKs are used?
You can choose **Minimum Android** from API 21 (Android 5.0) up to API 34 (Android 14) in the panel, while generated projects target modern Android (`compileSdk 35/36` / `targetSdk 35`) and imported Android/Flutter repos automatically use their required SDK and Gradle toolchain.

### Can I publish updates (v2, v3) over my existing app?
Yes. Every package built with Auto Release Key saves its keystore safely inside `.ghbuilder/keys/` in your private `ghbuilder-studio` repository, so future builds install cleanly over previous versions.

---

## Security & Privacy

- Your GitHub token never leaves your browser except to call `https://api.github.com` directly.
- Strict Content Security Policy (`default-src 'self'`) blocks external scripts and third-party tracking.
- Archive unpacking rejects path traversal and unsafe symlinks before compiling.

## Development & Tests

```bash
npm run check   # Verify JS module syntax
npm test        # Run unit tests (Node.js 22+)
npm start       # Serve locally on http://0.0.0.0:3000
```

No bundler or build step is required to deploy to GitHub Pages.

## License

MIT — see [LICENSE](LICENSE).
