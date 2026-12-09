# GHbuilder Setup and User Guide

GHbuilder is an open-source, serverless web studio that converts a website URL, HTML code, a ZIP archive, or a GitHub repository into a release-signed Android APK. All builds run inside your own private GitHub repository using GitHub Actions.

**Links**

- **Repository:** https://github.com/gh-builder-android/GHbuilder
- **Live Studio:** https://gh-builder-android.github.io/GHbuilder/
- **Releases:** https://github.com/gh-builder-android/GHbuilder/releases
- **Typical build time:** 5 to 10 minutes on GitHub Actions Linux runners

---

## Table of Contents

1. [Launch GHbuilder](#step-1-launch-ghbuilder)
2. [Create a GitHub Classic Token](#step-2-create-a-github-classic-token)
3. [Connect Your Workspace](#step-3-connect-your-workspace)
4. [Build Your First Signed APK](#step-4-build-your-first-signed-apk)
5. [Signing, Updates, and Keystore Management](#signing-updates-and-keystore-management)
6. [Troubleshooting](#troubleshooting)
7. [Security and Privacy](#security-and-privacy)

---

## Step 1: Launch GHbuilder

You can use the Live Studio directly, or host your own copy on GitHub Pages.

1. Open https://github.com/gh-builder-android/GHbuilder and select **Fork**. Keep the repository name as `GHbuilder`.
2. In your fork, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Select the `main` branch and the `/ (root)` folder, then select **Save**.
4. After one to two minutes, your studio is available at `https://<your-username>.github.io/GHbuilder/`.

---

## Step 2: Create a GitHub Classic Token

You do not need to create a build repository manually. You only need a GitHub Classic Personal Access Token with two scopes.

1. Select **Create GitHub Classic Token** on the GHbuilder sign-in screen, or open https://github.com/settings/tokens/new?scopes=repo,workflow&description=GHbuilder.
2. Confirm that the following scopes are selected:
   - **`repo`**: Allows GHbuilder to create your private `ghbuilder-studio` repository on first sign-in and to store release APKs.
   - **`workflow`**: Allows GHbuilder to install and trigger the build workflow at `.github/workflows/build-apk.yml`.
3. Choose an expiration period, select **Generate token**, and copy the token (it begins with `ghp_`).

> **Security note:** Your token stays in your browser and is sent only to `https://api.github.com`. Never share it with anyone.

---

## Step 3: Connect Your Workspace

1. Choose your preferred language from the language selector. GHbuilder supports 20 languages and switches automatically between left-to-right and right-to-left layouts.
2. Paste your GitHub Classic Token.
3. Optional: Select **Remember on this device** on a personal device. Under **Advanced**, you can also enter a custom `username/repo` name.
4. Select **Connect & Continue**.

On first connection, GHbuilder creates a private `ghbuilder-studio` repository in your account and installs the Android build workflow automatically.

---

## Step 4: Build Your First Signed APK

Open the **New Build** tab and choose a source:

| Source | Description |
|---|---|
| **Website** | Enter any `https://` or `http://` URL. The app opens the site in a native Android WebView with a custom status bar color, pull-to-refresh, fullscreen mode, and an offline retry screen. |
| **HTML code** | Paste HTML, CSS, and JavaScript to package as an offline Android app. |
| **ZIP file** | Upload archives of any size. Large files are split into chunks in the browser and reassembled during the build. Supports Web, React/Vite, Capacitor, Flutter, and native Android (Gradle) projects. |
| **GitHub repo** | Select a repository from your account or paste any public or private GitHub repository URL, including a subfolder. GHbuilder detects Native Android (Gradle, Kotlin, AGP up to 9.x with Gradle 9.3.1), Flutter, Capacitor, and Web projects. |

### App Configuration

- **App name and package name:** For example, `My App` and `com.example.myapp`.
- **Version and minimum Android version:** Set the minimum from API 21 (Android 5.0) to API 34 (Android 14). Generated apps target Android SDK 35 or 36.
- **App icon:** Upload a PNG, JPG, WebP, or SVG file. GHbuilder generates all Android mipmap densities automatically.
- **Permissions:** Enable only what your app needs: Internet, Camera, Microphone, GPS location, storage and files, and notifications (Android 13 and later).

Select **Build Signed APK**. After 5 to 10 minutes, download the APK from **History** or **My Apps**.

---

## Signing, Updates, and Keystore Management

1. **Automatic persistent keystore:** On the first build for a package name, GHbuilder creates a unique release keystore (a `.jks` file and a credentials `.json` file) in `.ghbuilder/keys/` inside your `ghbuilder-studio` repository. Future versions (v2, v3, and so on) install over v1 without issues.
2. **Custom keystore:** You can upload your own `.jks` or `.keystore` file, along with its password and alias, in the build form.
3. **Global GitHub Secrets (optional):** Repository secrets named `KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` can serve as a global fallback.
4. **Updates and keystore backup:** In **My Apps**, select **Build Update** to pre-fill the settings and increment `versionCode` automatically. Select the key icon on any app card to download its `.jks` file and view or copy the keystore password, key alias, and key password.

> **Important:** Keep your `.jks` file and passwords private and backed up. If you lose them, you cannot install updates over an existing installation or publish updates to Google Play.

---

## Troubleshooting

| Issue | Cause and Solution |
|---|---|
| Missing `workflow` permission error | Enable both `repo` and `workflow` scopes on your Classic Token. |
| Invalid or expired token | Copy the full token without extra spaces, or generate a new Classic Token. |
| Build does not start | Enable GitHub Actions in your private repository: **Settings → Actions → General → Allow all actions**. |
| Build fails | Open **Build log** in the **History** tab to see the exact Gradle, Flutter, or SDK error. |
| APK download link does not open | Sign in to GitHub in your browser. Downloads from private repositories require authentication. |
| Keystore not found in the modal | Keystores are created in `.ghbuilder/keys/` after the first build completes, unless you use global GitHub Secrets. |

---

## Security and Privacy

- Your token is stored in browser storage (`localStorage` or `sessionStorage`) and sent only to `https://api.github.com`.
- A strict Content Security Policy (`default-src 'self'`) blocks external scripts and third-party trackers.
- Temporary source files pushed for a build are removed from the repository after the APK release is published.
- Keep your build repository private. On shared devices, select **Remove token from this device** in **Settings**.
