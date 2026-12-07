# GHbuilder: Free Website to APK & HTML to APK Converter

Turn any **website, HTML code, ZIP archive, or GitHub repository** into a **release-signed Android APK** for free, using your own private GitHub account. No coding skills required, no servers, no upload limits, and 100% open source.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Support on SupportKori](https://img.shields.io/badge/Support%20Developer-SupportKori-orange?style=for-the-badge)](https://www.supportkori.com/muhammedomor)

- **Source Code:** https://github.com/gh-builder-android/GHbuilder
- **Official APK (built with GHbuilder):** https://github.com/gh-builder-android/GHbuilder/releases
- **Build Time:** about 5 to 10 minutes per APK on GitHub Actions
- **Languages:** 20 languages, including English (default), Bengali (বাংলা), Spanish, Chinese, Hindi, and Arabic, with RTL support


---

## What Can GHbuilder Do?

GHbuilder is an **APK builder that runs on GitHub's free infrastructure**. Choose a source, configure your app, and GitHub Actions compiles and signs it for you.

- **Website to APK:** Convert any `https://` or `http://` site into a fast Android WebView app, with custom status bar color, pull-to-refresh, fullscreen mode, and an offline retry page.
- **HTML to APK:** Turn self-contained HTML, CSS, and JavaScript into an offline Android app.
- **ZIP to APK (No Size Limits):** Large files are split into chunks in your browser and reassembled inside GitHub Actions, so there is no practical size cap.
- **GitHub Repo to APK:** Build native Android (Gradle, Kotlin, AGP up to 9.x, Gradle 9.3.1, compileSdk 36), Flutter, Capacitor, React, Vite, or static web repositories, from the root or a subfolder.

### Common Use Cases

- Turn a blog, portfolio, WordPress site, or web tool into an Android app.
- Package an HTML game, calculator, or utility as an installable APK.
- Build a Flutter, Capacitor, or React project into an APK without installing Android Studio.
- Use a free alternative to paid website-to-app converters.

---

## Key Features

- **Zero-Setup Private Workspace:** Connect once with a GitHub Classic Token (`repo` and `workflow` scopes). GHbuilder creates your private `ghbuilder-studio` repository and installs `.github/workflows/build-apk.yml` automatically.
- **Selectable Android Permissions:** Internet, Camera, Microphone, GPS Location, Storage/Files, and Android 13+ Notifications.
- **Persistent Release Signing and Keystore Export:** A release keystore is created and saved per package in `.ghbuilder/keys/` inside your private repo, or you can upload your own `.jks` or `.keystore` file. Rebuild from **My Apps** with one click to bump `versionCode`, or export your keystore and credentials anytime with the Keystore button.
- **Clean Workspace After Build:** Temporary source files are removed automatically after the signed APK is published to GitHub Releases.
- **Multilingual Interface:** The panel is available in 20 languages, including Bengali.

---

## Quick Start

1. Open the GHbuilder web panel, or deploy this repository via **GitHub Pages**.
2. Click **Create GitHub Classic Token** (the `repo` and `workflow` scopes are pre-selected) and paste your token.
3. GHbuilder creates your private `ghbuilder-studio` repository and sets up the Android build workflow.
4. Choose **Website**, **HTML code**, **ZIP file**, or **GitHub repo**, configure your app details and permissions, then click **Build Signed APK**.
5. Wait 5 to 10 minutes while GitHub Actions compiles and signs your APK. Download it from **History** or **My Apps**.

For manual fork and setup instructions, see [docs/SETUP.md](docs/SETUP.md).

---

## Frequently Asked Questions

### Is GHbuilder free?
Yes. GHbuilder runs on GitHub's free tier, and builds happen in your own private GitHub account. There is no subscription and no paid server.

### Do I need coding skills to convert a website to an APK?
No. For a website, you only need its URL. For HTML code, paste the code into the panel. For a GitHub repo, provide the repository link.

### How long does an APK build take?
Each build runs on GitHub Actions and usually finishes in **5 to 10 minutes**, depending on the project type (WebView, Flutter, or native Gradle).

### Which Android versions are supported?
In the panel, you can set **Minimum Android** from API 21 (Android 5.0) up to API 34 (Android 14). Generated projects target modern Android (`compileSdk 35/36`, `targetSdk 35`), and imported Android and Flutter repositories automatically use the SDK and Gradle toolchain they require.

### Can I publish updates (v2, v3) over an existing app?
Yes. Every package built with Auto Release Key saves its keystore in `.ghbuilder/keys/` in your private `ghbuilder-studio` repository, so future builds install cleanly over previous versions.

### Is my GitHub token safe?
Your token stays in your browser and is sent only to `https://api.github.com`. See [Security and Privacy](#security-and-privacy) for details.

### How is GHbuilder different from paid app builders?
GHbuilder does not use a hosted build service. APKs are compiled in your own GitHub account, signing keys are stored in your own repository, and the full source code is available under the MIT license.

---

## Developer and Support

GHbuilder is developed and maintained by **Muhammed Omor**.

- **Contact:** [muhammedomor.dev@gmail.com](mailto:muhammedomor.dev@gmail.com)
- **Bug reports and feature requests:** please use the [GitHub Issues](https://github.com/gh-builder-android/GHbuilder/issues) page so they can be tracked and discussed publicly.
- **Support the project:** If GHbuilder saves you time, you can support its ongoing development.

[![Support on SupportKori](https://img.shields.io/badge/Support%20Developer-SupportKori-orange?style=for-the-badge)](https://www.supportkori.com/muhammedomor)

---

## Security and Privacy

- Your GitHub token never leaves your browser, except to call `https://api.github.com` directly.
- A strict Content Security Policy (`default-src 'self'`) blocks external scripts and third-party tracking.
- Archive unpacking rejects path traversal and unsafe symlinks before compiling.

---

## Development and Tests

```bash
npm run check   # Verify JavaScript module syntax
npm test        # Run unit tests (Node.js 22+)
npm start       # Serve locally on http://0.0.0.0:3000
```

No bundler or build step is required to deploy to GitHub Pages.

---

## Keywords

Website to APK, HTML to APK, convert website to Android app, APK builder, free APK maker, no-code Android app builder, GitHub Actions APK, WebView app builder, Flutter APK builder, Capacitor APK, React to APK, Vite to APK, offline Android app, release-signed APK, keystore export.

---

## Contributing

Issues and pull requests are welcome. For major changes, please open an issue first to discuss the proposed change.

## License

MIT. See [LICENSE](LICENSE).
