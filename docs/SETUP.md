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

# GHbuilder — সম্পূর্ণ সেটআপ থেকে APK ডাউনলোড ও ফোনে ইন্সটল গাইড

**GHbuilder** হলো একটি ফ্রি ওপেন-সোর্স ক্লাউড অ্যান্ড্রয়েড স্টুডিও, যার মাধ্যমে কোনো মধ্যবর্তী সার্ভার বা আলাদা খরচ ছাড়াই যেকোনো **ওয়েবসাইট URL**, **HTML কোড**, **ZIP ফাইল** অথবা **GitHub রিপোজিটরি** থেকে সরাসরি আপনার নিজের GitHub অ্যাকাউন্টের ভেতরেই রিলিজ-সাইন্ড **Android APK** এবং Google Play Store-এর **AAB** তৈরি করা যায়।

সব বিল্ড ও সাইনিং সরাসরি আপনার নিজের GitHub অ্যাকাউন্টে **GitHub Actions**-এর মাধ্যমে সম্পন্ন হয়।

---

## শুরু করার আগে যা যা প্রয়োজন

- **একটি ফ্রি GitHub অ্যাকাউন্ট** (না থাকলে https://github.com থেকে বিনামূল্যে খুলে নিন)
- **ফোন বা কম্পিউটারের ব্রাউজার** (Google Chrome ব্যবহার করা ভালো)
- **একটি Android ফোন** (তৈরি করা APK ইন্সটল করে চালানোর জন্য)
- **সময়:** প্রথমবার সেটআপে ~২ মিনিট, আর প্রতিবার APK বিল্ড হতে ~৫–১০ মিনিট

> **লগইন ছাড়াই আগে টেস্ট করে দেখতে চান?**  
> হোম পেজে **"ডেমো ওয়ার্কস্পেস দেখুন (টোকেন ছাড়াই)"** বাটনে চাপ দিয়ে টোকেন ছাড়াই লাইভ মোবাইল প্রিভিউ, HTML স্টুডিও, স্টোর চেক এবং Android Studio `.zip` এক্সপোর্ট পরীক্ষা করতে পারবেন। (ক্লাউড থেকে আসল APK/AAB বানাতে শুধু GitHub Classic Token প্রয়োজন।)

---

## ধাপ ১: GHbuilder ওপেন করুন ও ভাষা বাছুন

1. ব্রাউজারে GHbuilder ওয়েবসাইটটি ওপেন করুন।
2. উপরের ডান পাশের ড্রপডাউন থেকে **বাংলা** (অথবা আপনার পছন্দের যেকোনো ২০টি ভাষার একটি) নির্বাচন করুন।
3. চাইলে পাশের চাঁদ/সূর্য আইকনে ক্লিক করে ডার্ক বা লাইট মোড পরিবর্তন করতে পারেন।

---

## ধাপ ২: GitHub Classic Token তৈরি করুন (শুধু প্রথমবার)

আপনার ব্রাউজার থেকে সরাসরি অফিসিয়াল GitHub API ব্যবহার করে ওয়ার্কস্পেস তৈরি ও Actions চালানোর জন্য একটি **GitHub Classic Token** লাগবে:

1. লগইন কার্ডে থাকা **"GitHub Classic Token তৈরি করুন"** বাটনে ট্যাপ করুন (এতে প্রয়োজনীয় ২টি পারমিশন অটো-সিলেক্ট অবস্থায় GitHub পেজ খুলবে)।
2. প্রয়োজন হলে আপনার GitHub অ্যাকাউন্টে লগইন করুন।
3. নিশ্চিত করুন নিচের **শুধু এই ২টি পারমিশন** টিক দেওয়া আছে:
   - **`repo`** — আপনার `ghbuilder-studio` ওয়ার্কস্পেস তৈরি ও APK রিলিজ সংরক্ষণ করার জন্য।
   - **`workflow`** — আপনার GitHub অ্যাকাউন্টের ভেতরে GitHub Actions চালু করে APK/AAB বিল্ড করার জন্য।
4. **Expiration** (মেয়াদ) থেকে পছন্দের সময় দিন (যেমন `90 days` বা ব্যক্তিগত কাজের জন্য `No expiration`)।
5. নিচে স্ক্রল করে **Generate token** বাটনে ক্লিক করুন।
6. তৈরি হওয়া টোকেনটি (`ghp_...` দিয়ে শুরু) **সাথে সাথে কপি করে রাখুন**, কারণ GitHub এটি শুধু একবারই দেখায়।

> **নিরাপত্তা:** আপনার টোকেন কোনো থার্ড-পার্টি সার্ভারে যায় না; এটি শুধু আপনার ব্রাউজারেই থাকে এবং সরাসরি `api.github.com`-এর সাথে কাজ করে। চাইলে GitHub সেটিংস থেকে যেকোনো সময় ১ ক্লিকে টোকেনটি মুছে দিতে পারবেন।

---

## ধাপ ৩: লগইন করুন ও নিজের বিল্ড ওয়ার্কস্পেস সেটআপ করুন

1. GHbuilder-এ ফিরে এসে **GitHub Classic Token** ঘরে কপি করা `ghp_...` টোকেনটি পেস্ট করুন।
2. **ওয়ার্কস্পেস রিপো দৃশ্যমানতা (`ghbuilder-studio`)** অপশন থেকে বেছে নিন:
   - **প্রাইভেট (নিরাপদ):** আপনার প্রজেক্ট, কী-স্টোর ও APK শুধু আপনার নিজের কাছে গোপন থাকবে (GitHub প্রাইভেট রিপোতে মাসে ২,০০০ মিনিট ফ্রি Actions দেয়)।
   - **পাবলিক (ওপেন-সোর্স):** রিপোটি সবার জন্য উন্মুক্ত থাকবে এবং GitHub Actions সম্পূর্ণ আনলিমিটেড ফ্রি চলবে।
3. নিজের ব্যক্তিগত ফোন বা পিসি হলে **"এই ডিভাইসে মনে রাখুন"** টিক দিন (অন্যের ডিভাইসে টিক দেবেন না)।
4. **"সংযুক্ত করুন ও এগিয়ে যান"** বাটনে ট্যাপ করুন।
5. কয়েক সেকেন্ড অপেক্ষা করুন—GHbuilder স্বয়ংক্রিয়ভাবে আপনার অ্যাকাউন্টে `ghbuilder-studio` রিপো তৈরি করে বিল্ড ওয়ার্কফ্লো সেটআপ করে দেবে।
   - *ভবিষ্যতে কখনো নতুন ওয়ার্কফ্লো আপডেটের নোটিশ এলে **আপডেট করুন** বাটনে চাপলেই সর্বশেষ ভার্সন বসে যাবে।*

---

## ধাপ ৪: নতুন প্রজেক্ট খুলুন ও সোর্স বেছে নিন

1. **প্রজেক্টস** ট্যাব থেকে **+ নতুন প্রজেক্ট** বাটনে ট্যাপ করুন।
2. প্রজেক্টের নাম দিয়ে **০১. সোর্স ও কনটেন্ট** অংশ থেকে ৪টির যেকোনো একটি উৎস বেছে নিন:
   - **ওয়েবসাইট:** আপনার লাইভ ওয়েবসাইটের URL (`https://` বা `http://`) দিন।
   - **HTML কোড:** নিজের HTML/CSS/JS দিন অথবা ৭টি রেডি **স্টার্টার টেমপ্লেট** (*লিঙ্ক ও প্রোফাইল*, *বিজনেস স্টোর*, *অফলাইন নোটস*, *নিউজ রিডার*, *লাইভ রেডিও*, *কুইজ*, *পোর্টফোলিও*) থেকে যেকোনো একটি নিয়ে **HTML স্টুডিও খুলুন** বাটনে ক্লিক করে লাইভ এডিট করুন।
   - **ZIP ফাইল:** যেকোনো Web ZIP বা Native Android/Flutter প্রজেক্টের ZIP দিন (বড় ফাইল হলে ব্রাউজার থেকেই স্বয়ংক্রিয়ভাবে খণ্ডে ভাগ হয়ে আপলোড হবে)।
   - **GitHub repo:** আপনার নিজের রিপো বাছুন অথবা যেকোনো পাবলিক GitHub রিপোর লিংক দিন। নেটিভ Android/Flutter রিপোর ক্ষেত্রে চাইলে **"GHbuilder-এ আলাদা সেটিংস দিন"** অথবা **"ZIP / Repo-র ভেতরেই দেওয়া আছে"** বেছে নিতে পারেন।

---

## ধাপ ৫: অ্যাপের নাম, প্যাকেজ আইডি ও আইকন সেট করুন

**০২. অ্যাপ পরিচয় ও লঞ্চার আইকন** অংশে:

1. **অ্যাপের নাম:** ফোনের হোম স্ক্রিনে আইকনের নিচে যে নাম দেখাবে (১–৪০ অক্ষর)।
2. **প্যাকেজ নাম:** একটি ইউনিক আইডি দিন (যেমন `com.yourname.myapp`)।
   - শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও ডট (`.`) ব্যবহার করুন, কোনো স্পেস দেবেন না।
   - **গুরুত্বপূর্ণ:** ভবিষ্যতে অ্যাপের নতুন আপডেট দিতে চাইলে প্যাকেজ নাম কখনো বদলাবেন না।
3. **ভার্সন নাম ও ভার্সন কোড:** প্রথম বিল্ডের জন্য `1.0.0` এবং `1` রাখুন। পরে `v2`, `v3` আপডেট দেওয়ার সময় ভার্সন কোড বাড়িয়ে `2`, `3` করবেন।
4. **ন্যূনতম Android:** ডিফল্ট `Android 7.0 (API 24)` রাখলে প্রায় ৯৭% ফোনে অ্যাপটি চলবে।
5. **অ্যাপ আইকন ও অ্যাডাপ্টিভ আইকন স্টুডিও (ঐচ্ছিক):** যেকোনো PNG, JPG, SVG বা WebP ছবি আপলোড করে ব্যাকগ্রাউন্ড কালার, প্যাডিং এবং আইকনের শেপ সেট করুন।

---

## ধাপ ৬: ডিজাইন, লিংক ওপেনিং ও পারমিশন সাজান

উপরের **ডিজাইন ও WebView** ট্যাবে যান:

1. **ডিজাইন ও আচরণ:** **স্ট্যাটাস বার কালার**, **স্প্ল্যাশ কালার** সেট করুন এবং প্রয়োজন অনুযায়ী **লঞ্চ স্প্ল্যাশ স্ক্রিন**, **টেনে রিফ্রেশ**, **ফুলস্ক্রিন মোড**, **পিঞ্চ-টু-জুম** ও **ব্যাক বাটনে এক্সিট নিশ্চিতকরণ** চালু/বন্ধ করুন।
2. **ক্লিন ব্রাউজার User-Agent:** আপনার সাইটে **Google লগইন** বা **অনলাইন পেমেন্ট গেটওয়ে** থাকলে এটি চালু রাখুন।
3. **বাইরের লিংক ও অতিরিক্ত ইন-অ্যাপ ডোমেইন:**
   - **অ্যাপের ভেতরেই খুলবে:** সব লিংক অ্যাপের ভেতরেই ওপেন হবে।
   - **ফোনের ব্রাউজারে খুলবে:** আপনার নিজের ওয়েবসাইট (এবং **অতিরিক্ত ইন-অ্যাপ ডোমেইন** ঘরে কমা দিয়ে লেখা লগইন/CDN ডোমেইনগুলো) অ্যাপের ভেতরেই চলবে, আর বাইরের থার্ড-পার্টি লিংকগুলো ফোনের Chrome ব্রাউজারে খুলবে।
4. **অ্যাপ পারমিশন:** অ্যাপের কাজের জন্য যতটুকু দরকার শুধু সেগুলোই টিক দিন (ওয়েবের জন্য **ইন্টারনেট** আবশ্যক; প্রয়োজনে **ক্যামেরা**, **মাইক্রোফোন**, **লোকেশন**, **স্টোরেজ**, **নোটিফিকেশন** দিন)।
5. **অ্যাডভান্সড ফিচার (ঐচ্ছিক):** চাইলে নিচে **নেটিভ বটম নেভিগেশন বার (০–৫টি ট্যাব)**, **window.GHBridge JS API**, **PIN/বায়োমেট্রিক অ্যাপ লক**, **ডিপ লিংক**, **OTA লাইভ আপডেট** এবং **কাস্টম CSS/JS** যুক্ত করতে পারবেন।

---

## ধাপ ৭: আউটপুট ফরম্যাট, সাইনিং ও বিল্ড শুরু করুন

এবার **বিল্ড ও সাইনিং** ট্যাবে যান:

1. **আউটপুট ফরম্যাট:**
   - **APK (সরাসরি ইন্সটল):** ফোনে সরাসরি ইন্সটল ও শেয়ার করার জন্য।
   - **AAB (Google Play Store):** Google Play Console-এ পাবলিশ করার জন্য।
   - **APK ও AAB উভয়:** একসাথে দুটো ফাইলই তৈরি হবে।
2. **বিল্ড ভ্যারিয়েন্ট:** আসল ব্যবহারের জন্য **Release (সাইন্ড প্রোডাকশন)** রাখুন (দ্রুত পরীক্ষার জন্য চাইলে `Debug` নিতে পারেন)।
3. **APK সাইজ অপ্টিমাইজেশন (ঐচ্ছিক):**
   - **R8 দিয়ে অ্যাপ সাইজ ছোট করুন:** অ্যাপের ফাইল সাইজ কমায় ও `mapping.txt` দেয়।
   - **CPU ABI অনুযায়ী আলাদা ছোট APK:** ফোনের প্রসেসর অনুযায়ী ছোট সাইজের APK + ইউনিভার্সাল APK বানায় (`AAB` বিল্ডের সময় এটি স্বয়ংক্রিয়ভাবে সামঞ্জস্য করে নেয়, তাই কোনো এরর আসে না)।
4. **রিলিজ সাইনিং (APK Key):** ডিফল্ট **"অটো রিলিজ কী"** রাখুন। প্রতিটি প্যাকেজের জন্য আপনার রিপোর `.ghbuilder/keys/` ফোল্ডারে নিজস্ব `.jks` কী সেভ থাকে, ফলে পরের `v2`, `v3` আপডেটগুলো পুরোনো অ্যাপ আনইন্সটল করা ছাড়াই ইন্সটল হয়।
5. চাইলে **স্টোর চেক** বাটনে চাপ দিয়ে সব ঠিক আছে কিনা যাচাই করুন, এরপর **"Signed APK বানান"** বাটনে ট্যাপ করুন। ফাইল আপলোড শেষ হয়ে **"বিল্ড শুরু হয়েছে"** লেখা না আসা পর্যন্ত কয়েক সেকেন্ড পেজটি খোলা রাখুন।

---

## ধাপ ৮: ৫–১০ মিনিট অপেক্ষা করুন ও APK ডাউনলোড করুন

1. **ইতিহাস** ট্যাবে (অথবা প্রজেক্টের ভেতর **রিলিজ ও কিট → রিলিজসমূহ**) যান।
2. GitHub Actions-এ বিল্ড হতে সাধারণত **৫ থেকে ১০ মিনিট** সময় লাগে; এখানে লাইভ স্ট্যাটাস দেখা যাবে।
3. স্ট্যাটাস **সম্পন্ন** হলে:
   - সরাসরি **APK ডাউনলোড** বাটনে চাপ দিয়ে ফাইলটি নামিয়ে নিন, **অথবা**
   - অন্য ফোনে নিতে চাইলে **QR ইনস্টল** চেপে ক্যামেরা দিয়ে স্ক্যান করুন।

> **প্রাইভেট রিপোর ক্ষেত্রে জরুরি তথ্য:**  
> আপনার ওয়ার্কস্পেস রিপো **প্রাইভেট** হলে, ফোনের ব্রাউজার (Chrome) থেকে APK ডাউনলোড করার সময় ওই ব্রাউজারে আপনার GitHub অ্যাকাউন্ট লগইন করা থাকতে হবে—নাহলে GitHub `404` দেখাবে।

---

## ধাপ ৯: নিজের Android ফোনে APK ইন্সটল করে চালান

1. ফোনের **Downloads** ফোল্ডার (অথবা Chrome-এর **Downloads** মেনু) খুলে ডাউনলোড করা `.apk` ফাইলে ট্যাপ করুন।
2. **প্রথমবার ইন্সটলের অনুমতি দিন:**
   - ফোন যদি বলে *"For your security, your phone isn't allowed to install unknown apps from this source"* — তাহলে **Settings** চাপুন → **Allow from this source** অন করে ব্যাক আসুন।
3. এবার **Install** বাটনে ট্যাপ করুন।
4. **Google Play Protect সতর্কবার্তা এলে (স্বাভাবিক বিষয়):**
   - যেহেতু অ্যাপটি এখনো Play Store থেকে নয় বরং আপনার নিজস্ব কী দিয়ে সাইন করা, তাই Play Protect দেখাতে পারে *"Unrecognized app"* বা *"Play Protect doesn't recognize this app's developer"*।
   - ভয় পাবেন না—**More details**-এ ট্যাপ করে **Install anyway** দিন (অথবা স্ক্যান করতে বললে স্ক্যান করে ইন্সটল সম্পন্ন করুন)।
5. ইন্সটল শেষ হলে **Open** চাপুন—আপনার তৈরি Android অ্যাপটি এখন ফোনে চালু হয়ে যাবে!

---

## ধাপ ১০: কী-স্টোর ব্যাকআপ, আপডেট (v2+) ও পাবলিক রিপো

- **কী-স্টোর ব্যাকআপ রাখুন:** **প্রজেক্টস** (বা **রিলিজ ও কিট**) থেকে **কী-স্টোর** বাটনে চাপ দিয়ে আপনার `.jks` ফাইল ডাউনলোড ও পাসওয়ার্ড কপি করে নিরাপদে রাখুন। এটি হারালে ভবিষ্যতে একই অ্যাপে আপডেট বা Play Store রিলিজ দেওয়া যাবে না।
- **নতুন আপডেট বের করতে (`v2`, `v3`):** প্রজেক্টে **আপডেট বানান** চাপুন, একই **প্যাকেজ নাম** রেখে **ভার্সন কোড** ১ বাড়িয়ে (`2`) আবার বিল্ড দিন। ইউজাররা আগের ডাটা না হারিয়েই আপডেট করতে পারবে।
- **পাবলিক অ্যাপ রিপো তৈরি (অটো অ্যাকশন + ব্যাজসহ):** **রিলিজ ও কিট → এক্সপোর্ট ও অডিট → সরাসরি GitHub-এ পাবলিক অ্যাপ রিপো তৈরি করুন** অংশ থেকে সম্পূর্ণ Android কোড, `Build with GHbuilder` ব্যাজ এবং স্বয়ংসম্পূর্ণ GitHub Actions ওয়ার্কফ্লোসহ নতুন পাবলিক রিপো তৈরি করতে পারবেন।

---

## সাধারণ সমস্যার সমাধান

| সমস্যা | সমাধান |
| --- | --- |
| টোকেনে `workflow` পারমিশন এরর দেখাচ্ছে | GitHub থেকে Classic Token বানানোর সময় **`repo`** এবং **`workflow`**—দুটোই টিক দেওয়া আছে কিনা দেখে নতুন টোকেন দিন। |
| ডাউনলোড লিংকে `404` আসছে | প্রাইভেট রিপো থেকে নামাতে ফোনের Chrome ব্রাউজারে আপনার GitHub অ্যাকাউন্ট লগইন থাকতে হবে। |
| বাইরের Native/Flutter রিপো বিল্ড ফেল করছে | **ইতিহাস** ট্যাব থেকে **বিল্ড লগ** খুলে দেখুন কোন কোড বা `google-services.json` ফাইলের কারণে Gradle/Flutter আটকেছে। |
| নতুন আপডেটের পর পুরোনো আচরণ দেখাচ্ছে | ব্রাউজারে GHbuilder পেজটি একবার রিলোড করুন এবং নতুন বিল্ডের আগে **ভার্সন কোড** বাড়িয়ে নিন। |
| আগের অ্যাপের ওপর নতুন APK ইন্সটল হচ্ছে না | আগের বিল্ডের **প্যাকেজ নাম** হুবহু এক রাখুন এবং একই **অটো রিলিজ কী** (`.jks`) ব্যবহার করুন। |























