# GHbuilder Setup & User Guide


**GHbuilder** is an open-source, zero-server web studio that turns any Website URL, HTML code, ZIP archive, or GitHub repository into a **release-signed Android APK** directly inside your own private GitHub repository using **GitHub Actions**.

- **Official Repository:** https://github.com/gh-builder-android/GHbuilder
- **Live Web Studio:** https://gh-builder-android.github.io/GHbuilder/
- **Official Android APK Releases:** https://github.com/gh-builder-android/GHbuilder/releases
- **Typical Build Time:** **5–10 minutes** on GitHub Actions Linux runners

---

## Step 1: Launch GHbuilder (Live Studio or Your Own Fork)

You can use the live web panel or official Android APK directly, or host your own copy on GitHub Pages:

1. Open `https://github.com/gh-builder-android/GHbuilder` and click **Fork** (keep the repository name `GHbuilder`).
2. In your forked repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose `Deploy from a branch`, select **Branch** `main` and folder `/ (root)`, then click **Save**.
4. After 1–2 minutes, your studio will be live at `https://<your-username>.github.io/GHbuilder/`.

---

## Step 2: Create a GitHub Classic Token

You do **not** need to create a build repository manually. You only need a **GitHub Classic Personal Access Token**:

1. Click **Create GitHub Classic Token** on the GHbuilder login screen (or open https://github.com/settings/tokens/new?scopes=repo,workflow&description=GHbuilder).
2. Make sure these **two scopes** are selected:
   - `repo` — Allows GHbuilder to automatically create your private `ghbuilder-studio` build repository on first sign-in and store release APKs.
   - `workflow` — Allows installing and triggering the Android APK builder workflow (`.github/workflows/build-apk.yml`) via GitHub Actions.
3. Choose an expiration period, click **Generate token**, and copy your token (`ghp_...`).

> For security, your token stays strictly in your browser and communicates directly with `https://api.github.com`. Never share your token with anyone.

---

## Step 3: Connect & Auto-Initialize Your Private Workspace

1. Open GHbuilder and choose your preferred language from the top picker (supports 20 world languages with automatic LTR/RTL layout).
2. Paste your **GitHub Classic Token**.
3. Optionally check **Remember on this device** on personal devices (under **Advanced**, you can also enter a custom `username/repo` name if desired).
4. Click **Connect & Continue**.
5. On your first connection, GHbuilder automatically creates a **private** `ghbuilder-studio` repository in your GitHub account and installs the Android build workflow.

---

## Step 4: Build Your First Signed APK

Go to the **New Build** tab and choose one of the four build sources:

| Source | How It Works |
|---|---|
| **Website** | Enter any `https://` or `http://` URL. Compiles a native Android WebView APK with custom status bar color, pull-to-refresh, fullscreen mode, and offline retry UI. |
| **HTML code** | Paste standalone HTML/CSS/JS code to package an offline Android app. |
| **ZIP file** | No file-size limit — large ZIP archives automatically split into chunks in your browser and reassemble in GitHub Actions. Supports Web, React/Vite, Capacitor, Flutter, and Native Android/Gradle projects. |
| **GitHub repo** | Pick a repository from your account or paste any GitHub repo URL (full repo or subfolder). Auto-detects Native Android (Gradle / Kotlin / AGP up to 9.x & Gradle 9.3.1), Flutter, Capacitor, and Web projects. |

**App Configuration & Permissions:**
- **App Name & Package Name:** For example `My App` and `com.example.myapp`
- **Version & Minimum Android:** Choose Minimum Android from API 21 (Android 5.0) to API 34 (Android 14); generated apps target modern Android SDK 35/36.
- **App Icon:** Upload PNG, JPG, WebP, or SVG — GHbuilder automatically generates all Android mipmap icon densities.
- **Permissions:** Toggle only the Android permissions your app needs (Internet, Camera, Microphone, GPS Location, Storage/Files, Android 13+ Notifications).

Click **Build Signed APK**. After **5–10 minutes**, download your release-signed APK from **History** or **My Apps**.

---

## Release Signing, Updates (v2+) & Keystore Export

1. **Automatic Persistent Keystore:** On the first build of any package name, GHbuilder generates and saves a unique release keystore (`.jks` + credentials `.json`) inside `.ghbuilder/keys/` in your private `ghbuilder-studio` repository. All future **v2, v3+** updates install seamlessly over **v1**.
2. **Custom Keystore Upload:** You can also upload your own `.jks` or `.keystore` file with password and alias in the build form.
3. **Global GitHub Secrets Fallback (Optional):** Repository Actions secrets (`KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) are supported as a global fallback.
4. **One-Click Updates & Keystore Backup:** In **My Apps**, click **Build Update** to pre-fill app settings and increment `versionCode` automatically. Click the **Keystore** (key icon) button on any app card to download its `.jks` file and view or copy its `Keystore Password`, `Key Alias`, and `Key Password`.

> Keep your `.jks` file and passwords strictly private. If lost, you will not be able to install updates over existing installations or publish updates to Google Play Store.

---

## Troubleshooting

| Issue | Cause & Fix |
|---|---|
| Missing `workflow` permission error | Ensure both `repo` and `workflow` scopes are enabled on your GitHub Classic Token. |
| Invalid or expired token | Check that you copied the full token without extra spaces, or generate a fresh Classic Token. |
| Build does not start | Verify GitHub Actions is enabled in your private repo: **Settings → Actions → General → Allow all actions**. |
| Build fails | Open **Build log** in the **History** tab to inspect exact Gradle, Flutter, or SDK logs. |
| APK download link does not open | You must be signed into your GitHub account in the browser to download release assets from your private repository. |
| Keystore not found in modal | Keystores are created in `.ghbuilder/keys/` after the first build completes (unless you used global GitHub Secrets). |

---

## Security & Privacy

- Your GitHub Classic Token stays in browser storage (`localStorage` or `sessionStorage`) and only communicates with `https://api.github.com`.
- Strict Content Security Policy (`default-src 'self'`) prevents external scripts or third-party trackers.
- Temporary source files pushed for a build are automatically cleaned from the repository after publishing the APK release.
- Keep your build repository **Private**, and click **Remove token from this device** in **Settings** when using a shared device.
