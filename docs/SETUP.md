# GHbuilder — Complete Step-by-Step Setup & APK Installation Guide

**GHbuilder** lets you convert any **Website URL**, **HTML code**, **ZIP file**, or **GitHub repository** into a release-signed **Android APK** (for direct phone installation) or **AAB** (for Google Play Store) directly from your browser—with zero third-party servers, databases, or fees.

All builds run securely inside your own GitHub account using **GitHub Actions**.

---

## Before You Start

- **A free GitHub account** (create one at https://github.com if you do not have one)
- **A browser** on your Android phone or computer (Chrome recommended)
- **An Android phone** to install and test your APK
- **Time required:** ~2 minutes for first-time setup, ~5–10 minutes per cloud build

> **Want to explore first without logging in?**  
> On the home screen, tap **Try Demo Workspace (No Token)** to test the live mobile preview, HTML Studio, Store Readiness Audit, and Android Studio `.zip` export immediately. (A GitHub Classic Token is only needed when you are ready to run cloud APK/AAB builds.)

---

## Step 1: Open GHbuilder & Choose Your Language

1. Open the GHbuilder web app in your browser.
2. At the top-right bar, select your preferred language from the dropdown (**English**, **বাংলা**, and 18 more languages).
3. Optionally tap the Moon/Sun icon to switch between Light and Dark themes.

---

## Step 2: Create a GitHub Classic Token (One-Time Setup)

GHbuilder needs a **GitHub Classic Personal Access Token** so your browser can create your build workspace and run GitHub Actions directly via official `api.github.com`.

1. On the login card, tap **Create GitHub Classic Token** (this opens GitHub with the exact required scopes already pre-selected).
2. Log in to GitHub if asked.
3. Verify that **only these 2 permissions** are checked:
   - **`repo`** — Allows GHbuilder to create your `ghbuilder-studio` workspace, store APK releases, and optionally create public app repos.
   - **`workflow`** — Allows GHbuilder to install and trigger the Android cloud compiler via GitHub Actions.
4. Choose a **Token expiration** (for example, `90 days` or `No expiration` for personal use).
5. Scroll down and click **Generate token**.
6. **Copy the generated token immediately** (it starts with `ghp_...`). Keep it safe—GitHub only displays it once.

> **Security note:** Your token never goes to any middleman server. It stays in your browser and talks strictly to official GitHub APIs. You can revoke or delete it in 1 click anytime from GitHub Settings.

---

## Step 3: Sign In & Auto-Provision Your Build Workspace

1. Go back to GHbuilder and paste your `ghp_...` token into the **GitHub Classic Token** field.
2. Under **Workspace repository visibility (`ghbuilder-studio`)**, choose:
   - **Private (Recommended):** Keeps your app configurations, keystores, and builds private to your account (GitHub gives 2,000 free Actions minutes/month on private repos).
   - **Public (Open Source):** Makes your workspace public and gives unlimited free Actions minutes on GitHub.
3. Check **Remember on this device** if you are on your personal phone or PC (uncheck on shared devices).
4. Tap **Connect & Continue**.
5. Wait a few seconds—GHbuilder automatically creates your `ghbuilder-studio` repository and installs the Android build workflow.
   - *If an **Update** prompt appears later when a newer workflow version is released, click **Update** to stay on the latest compiler.*

---

## Step 4: Create a New Project & Pick Your Source

1. From the **Projects** tab, tap **+ New Project**.
2. Enter a project name and choose one of the **4 sources** under **01. Source & Content**:
   - **Website:** Paste your live `https://` or `http://` website URL (for example `https://example.com`).
   - **HTML code:** Paste your own HTML/CSS/JS, or pick one of the **7 Starter Templates** (*Link-in-Bio*, *Business Store*, *Offline Notes*, *News Reader*, *Live Radio/Stream*, *Interactive Quiz*, *Portfolio Site*) and edit interactively in **Open HTML Studio**.
   - **ZIP file:** Upload any static website ZIP or Native Android/Flutter project ZIP (oversized ZIPs split into chunks automatically).
   - **GitHub repo:** Select one of your repositories or paste any public GitHub URL, choose a branch and folder. For Native Android/Flutter projects, choose whether to **Customize here in GHbuilder** or keep settings **Already inside ZIP / Repo**.

---

## Step 5: Configure App Identity & Adaptive Icon

Under **02. App Identity & Adaptive Icon**:

1. **App name:** The display name shown under your app icon on Android (1–40 characters).
2. **Package name:** A unique reverse-domain ID (for example `com.yourname.myapp`).
   - Use lowercase letters and dots only (at least two segments, no spaces).
   - **Important:** Do not change the Package Name later if you want to release updates over existing installs.
3. **Version name & Version code:** Keep `1.0.0` and `1` for your first release. For future updates (`v2`, `v3`), increase Version Code to `2`, `3`, etc.
4. **Minimum Android:** Default `Android 7.0 (API 24)` supports ~97% of active Android devices.
5. **App icon & Adaptive Icon Studio (Optional):** Upload any PNG, JPG, SVG, or WebP image—adjust **Background** color, **Padding %**, and preview Squircle/Circle/Rounded shapes live.

---

## Step 6: Customize Appearance, Link Routing & Permissions

Switch to the **Design & Web** tab:

1. **Colors & Behavior:** Pick your **Status bar color**, **Splash background**, and toggle **Launch splash screen**, **Pull down to refresh**, **Fullscreen mode**, **Pinch-to-zoom**, and **Confirm exit on Back**.
2. **Browser-friendly User-Agent:** Enable this if your website uses **Google Sign-In** or **online payment gateways**.
3. **External links & Extra in-app domains:**
   - **Open inside app:** Keeps all links inside your Android app.
   - **Open in browser:** Opens third-party links in the phone's Chrome/default browser while keeping your own website (and any comma-separated hosts added to **Extra in-app domains**, such as OAuth or CDN domains) inside your app.
4. **App Permissions:** Enable only what your app uses (**Internet** is required for web apps; optionally enable **Camera**, **Microphone**, **Location**, **Storage / Files**, **Notifications**).
5. **Pro Features (Optional):** Expand **Native Bottom Navigation Bar (0–5 tabs)** or **WebView Pro, JS Bridge & Security** for bottom tabs, `window.GHBridge` native APIs, PIN/Biometric App Lock, Deep Links, OTA web updates, or Custom CSS/JS.

---

## Step 7: Choose Output Format, Signing & Start the Build

Switch to the **Build & Sign** tab:

1. **Output Format:**
   - **APK (Direct Install):** Best for installing directly on Android phones and sharing with users.
   - **AAB (Google Play Store):** Required bundle format for uploading to Google Play Console.
   - **APK + AAB:** Compiles both files in one run.
2. **Build variant:** Keep **Release (Signed Production)** for real apps (choose **Debug** only for quick test builds).
3. **Size Optimization (Optional):**
   - **Optimize & shrink with R8:** Reduces app size and outputs `mapping.txt`.
   - **Split APK by CPU ABI:** Generates smaller per-CPU APKs plus a universal APK (automatically handled safely alongside AAB builds).
4. **Release Signing (APK Key):** Keep **Auto Release Key** selected. GHbuilder automatically generates and safely stores a dedicated `.jks` key per package inside `.ghbuilder/keys/` in your repo so future updates install cleanly without uninstalling v1.
5. Tap **Store Check** (optional) to verify Play Store readiness, then tap **Build Signed APK**.
6. Keep the page open for a few seconds while files upload to GitHub, until **Build started** appears.

---

## Step 8: Track Progress & Download the Built APK

1. Open the **History** tab (or **Store & Releases → Releases** inside your project).
2. Watch the live build progress—compiling on GitHub Actions typically takes **5–10 minutes**.
3. When the status turns **Done**:
   - Tap **Download APK** directly on your phone, **or**
   - Tap **QR Install** and scan the QR code with another Android phone's camera.

> **Important if your workspace repo is Private:**  
> When tapping **Download APK** or scanning the QR link for a **Private** repository, make sure you are signed in to your GitHub account inside your phone's browser (Chrome), otherwise GitHub will show a `404` page.

---

## Step 9: Install & Run the APK on Your Android Phone

1. Open your phone's **Downloads** app (or Chrome → **Downloads**) and tap the downloaded `.apk` file.
2. **Allow unknown apps (first time only):**
   - If Android prompts *"For your security, your phone isn't allowed to install unknown apps from this source"*, tap **Settings** → turn ON **Allow from this source** → go back.
3. Tap **Install**.
4. **Google Play Protect prompt (normal for self-signed APKs):**
   - Because the APK is signed by your personal key and not yet downloaded from Google Play Store, Play Protect may say *"Unrecognized app"* or *"Play Protect doesn't recognize this app's developer"*.
   - Tap **More details** → tap **Install anyway** (or allow the quick Play Protect scan if prompted).
5. Once installation finishes, tap **Open**—your Android app is now installed and running on your phone!

---

## Step 10: Keystore Backup, App Updates (v2+) & Public Repos

- **Back up your Keystore:** Go to **Projects** (or **Store & Releases**) → **Keystore**, download your `.jks` file, and copy the passwords somewhere safe. Losing this key prevents updating existing installations or Play Store listings.
- **Release app updates (`v2`, `v3`…):** Open your project card → **Build Update**, edit any settings, keep the same **Package name**, let **Version code** increment (`2`), and build again. Users can install `v2` right over `v1` without losing data.
- **Publish a Public Open-Source App Repo:** Under **Store & Releases → Export & Audit → Create Public App Repo on GitHub**, you can push a ready repository with your Android Gradle project, `Build with GHbuilder` README badge, and a self-contained GitHub Actions workflow so builds run automatically inside that repo too.

---

## Troubleshooting

| Issue | Solution |
| --- | --- |
| *"Missing workflow permission"* error | Recreate or update your Classic Token on GitHub with both **`repo`** and **`workflow`** checkboxes enabled. |
| Download link shows `404` | Your workspace is Private—sign in to GitHub in your mobile Chrome browser before downloading the APK. |
| Build fails on external Native/Flutter repo | Open **Build log** in **History** to inspect the exact Gradle/Flutter error (e.g., missing `google-services.json` or repo syntax issues). |
| App installed, but old changes still show | Reload GHbuilder once to refresh cached workflows, and bump **Version code** before building an update. |
| Cannot install update over old APK | Ensure **Package name** matches the previous version and use the same saved **Release Key** (`.jks`). |