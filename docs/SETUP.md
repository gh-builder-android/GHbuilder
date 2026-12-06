# GHbuilder সেটআপ গাইড

এই গাইডে তিনটি ধাপ: GHbuilder নিজের অ্যাকাউন্টে চালু করা, token বানানো, এবং প্রথম APK বানানো। কোনো server, database বা অন্য সার্ভিস লাগে না।

---

## ধাপ ১: GHbuilder fork করুন ও Pages চালু করুন

1. GHbuilder repo-র পেজে **Fork** বোতামে ক্লিক করুন। নাম `GHbuilder` রাখুন (অন্য নাম দিলে প্যানেলের URL বদলাবে)।
2. আপনার fork-এ যান: **Settings → Pages**।
3. **Build and deployment → Source**: `Deploy from a branch`।
4. **Branch**: `main`, folder: `/ (root)`, তারপর **Save**।
5. কয়েক মিনিট পর প্যানেল খুলবে: `https://<আপনার-username>.github.io/GHbuilder/`

## ধাপ ২: নিজের private build repo তৈরি করুন

1. https://github.com/new
2. নাম দিন, যেমন `my-apk-builds`।
3. **Private** নির্বাচন করুন। **এটি অবশ্যই private রাখুন।** সোর্স ফাইল git history-তে থেকে যায়।
4. README যোগ করার দরকার নেই, প্যানেল নিজে যোগ করবে।

## ধাপ ৩: Fine-grained token বানান

1. https://github.com/settings/personal-access-tokens/new
2. **Token name:** `GHbuilder`
3. **Expiration:** আপনার পছন্দমতো (৩০–৯০ দিন ভালো)।
4. **Repository access:** **Only select repositories** → শুধু ধাপ ২-এর repo বেছে নিন।
5. **Permissions** (Repository permissions):

| Permission | মান |
|---|---|
| Contents | Read and write |
| Actions | Read and write |
| Workflows | Read and write |
| Metadata | Read-only (স্বয়ংক্রিয়) |

6. **Generate token** → কপি করুন। এটি একবারই দেখানো হবে।

> Token শুধু ওই একটি repo-তে কাজ করবে। অন্য কোনো repo বা আপনার অ্যাকাউন্টের বাকি অংশে ঢুকতে পারবে না। তবু কাউকে শেয়ার করবেন না।

## ধাপ ৪: প্যানেলে সংযুক্ত করুন

1. প্যানেল খুলুন।
2. **GitHub token** ঘরে token পেস্ট করুন।
3. **Build repo** ঘরে লিখুন: `আপনার-username/my-apk-builds`।
4. **সংযুক্ত করুন** চাপুন।
5. প্রথমবার **সেটআপ করুন** বোতাম আসবে। চাপুন। এতে build workflow repo-তে বসে যাবে।

এরপর **নতুন বিল্ড** ট্যাব থেকে প্রথম APK বানান।

---

## কোন উৎসে কী দিবেন

| উৎস | দিতে হবে |
|---|---|
| ওয়েবসাইট | https-এর একটি URL। অ্যাপ সেটি WebView-তে খুলবে |
| HTML কোড | একটি পূর্ণ HTML পেজ। এটি index.html হিসেবে ব্যবহৃত হবে |
| ZIP ফাইল | ওয়েব প্রজেক্টের ZIP। মূলে বা একটি ফোল্ডারের ভেতরে `index.html` থাকতে হবে। সর্বোচ্চ ৪০ MB |
| GitHub repo | আপনার যে repo-তে token-এর অনুমতি আছে, সেটি বেছে নিন। Folder-এ `index.html` থাকতে হবে। সর্বোচ্চ ৩০০ ফাইল |

প্রতিটি বিল্ডের জন্য: অ্যাপের নাম, প্যাকেজ নাম (যেমন `com.example.myapp`), সংস্করণ, ন্যূনতম Android, এবং ঐচ্ছিক PNG আইকন (বর্গাকার, কমপক্ষে 192×192)।

---

## Signed APK (Play Store-এর জন্য, ঐচ্ছিক)

প্রথমে একটি keystore তৈরি করুন (Android Studio বা `keytool`)। তারপর এই Actions secrets যোগ করুন: repo → **Settings → Secrets and variables → Actions → New repository secret**।

| Secret | মান |
|---|---|
| `KEYSTORE_B64` | keystore ফাইলের base64 (`base64 -w0 release.jks`) |
| `KEYSTORE_PASSWORD` | keystore-এর password |
| `KEY_ALIAS` | key-এর alias |
| `KEY_PASSWORD` | key-এর password |

Secret যোগ হলে পরের বিল্ডগুলো signed release APK হবে। না থাকলে debug APK।

> keystore হারালে Play Store-এ আপডেট দেওয়া যাবে না। এর backup নিজের কাছে রাখুন।

---

## সমস্যা সমাধান

| সমস্যা | কারণ ও সমাধান |
|---|---|
| "Resource not accessible by personal access token" বা সেটআপে 403 | token-এ **Workflows: Read and write** নেই। Token Edit করে যোগ করুন (নতুন token লাগবে না) |
| "লেখার অনুমতি নেই" | token-এ Contents ও Actions-এ Read and write আছে কি না দেখুন, এবং repo-টি token-এ বেছে নেওয়া হয়েছে কি না |
| "Token বৈধ নয়" | token মেয়াদোত্তীর্ণ বা ভুল কপি হয়েছে। নতুন token বানান |
| বিল্ড শুরু হচ্ছে না | Actions চালু আছে কি না: repo → Settings → Actions → General → Allow all actions |
| "index.html পাওয়া যায়নি" | ZIP বা folder-এর মূলে index.html রাখুন |
| "বিল্ড ব্যর্থ" | বিল্ড ইতিহাসে **বিল্ড লগ** খুলে দেখুন। Gradle বা SDK-এর ত্রুটি সেখানে থাকে |
| ডাউনলোড খুলছে না | ডাউনলোড লিংক GitHub-এ লগইন করা থাকলেই কাজ করে |
| Workflow-এর নতুন সংস্করণ আছে | প্যানেল সেটআপ স্ক্রিনে **আপডেট করুন** দেখালে চাপুন |
| Push/cleanup ব্যর্থ লগে warning | repo-তে branch protection থাকলে সেটি বন্ধ করুন বা বাদ দিন। বিল্ড তবু চলে |

---

## নিরাপত্তা-সংক্রান্ত নোট

- Token আপনার ব্রাউজারে থাকে এবং শুধু GitHub-এর API-তে যায়। অন্য কোথাও পাঠানো হয় না।
- "এই ডিভাইসে মনে রাখুন" চালু না করলে token ব্রাউজার বন্ধ করলে মুছে যায়।
- সর্বজনীন বা অন্যের কম্পিউটারে "মনে রাখুন" চালু করবেন না। সেখানে token মুছে ফেলতে **এই ডিভাইস থেকে token মুছুন** ব্যবহার করুন।
- প্যানেল বাইরের কোনো script লোড করে না (Content Security Policy দিয়ে বন্ধ)।
- Build repo private রাখুন, এবং token মেয়াদের শেষে নতুন বানান।
