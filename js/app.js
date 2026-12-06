/* GHbuilder প্যানেল। কোনো inline script নেই; ব্যবহারকারীর তথ্য সবসময় textContent-এ বসে। */
import { createGitHub, base64ToBytes, GitHubError } from './github.js?v=6';
import { generateProject } from './android.js?v=6';
import { getLang, setLang, t, applyStatic, LANGS, LANG_NAMES } from './i18n.js?v=6';
import {
  ALLOWED_MIN_SDK,
  DEFAULT_PERMISSIONS,
  LIMITS,
  REPO_RE,
  VERSION_RE,
  isSafeBranch,
  isValidPackageName,
  isValidWebsiteUrl,
  isZip,
  makeRunLabel,
  normalizeHexColor,
  normalizeRepoPath,
  normalizeVersionCode,
  normalizeWebsiteUrl,
  parseGithubRepoRef,
} from './validate.js?v=6';

const WORKFLOW_PATH = '.github/workflows/build-apk.yml';
const DEFAULT_BUILD_REPO = 'ghbuilder-studio';
const SESSION_KEY = 'ghb.session';
const META_KEY = 'ghb.meta';
const APPS_KEY = 'ghb.apps';
const ENC = new TextEncoder();
const DEC = new TextDecoder();
const SAFE_LINK = /^https:\/\/(github\.com|objects\.githubusercontent\.com|api\.github\.com)\//;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const app = {
  token: null,
  gh: null,
  repo: null,
  branch: null,
  user: null,
  repoList: null,
  tree: null,
  template: null,
  polls: new Map(),
  setupKey: null,
  apps: [],
  updatingApp: null,
  repackagingFrom: null,
  ghFetching: 0,
  activeKeystore: null,
};

/* ============ স্টোরেজ ============ */
function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(data, remember) {
  clearSession();
  try {
    (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(data));
  } catch { /* ignore storage restrictions */ }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch { /* ignore */ }
}

function readMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch { return {}; }
}

function rememberBuild(id, info) {
  try {
    const meta = readMeta();
    meta[id] = info;
    const keys = Object.keys(meta).sort((a, b) => (meta[b].createdAt > meta[a].createdAt ? 1 : -1));
    const trimmed = {};
    for (const k of keys.slice(0, 100)) trimmed[k] = meta[k];
    localStorage.setItem(META_KEY, JSON.stringify(trimmed));
  } catch { /* ignore */ }
}

function readLocalApps() {
  try { return JSON.parse(localStorage.getItem(APPS_KEY) || '{}'); } catch { return {}; }
}

function saveLocalApp(profile) {
  try {
    const map = readLocalApps();
    map[profile.packageName] = profile;
    localStorage.setItem(APPS_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

/* ============ UI helpers ============ */
function notify(message, isError = false) {
  const n = $('#notice');
  n.textContent = message;
  n.classList.toggle('error', isError);
  n.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { n.hidden = true; }, 4500);
}

function setBusy(btn, busy, customLabel) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('is-busy', busy);
  if (busy) {
    btn.dataset.label ??= btn.textContent;
    btn.textContent = customLabel || t('submitting');
  } else if (btn.dataset.label) {
    btn.textContent = btn.dataset.label;
    delete btn.dataset.label;
  }
}

function setBootStatus(key = 'bootLoading') {
  const el = $('#bootMessage');
  if (el) el.textContent = t(key);
}

function showPushModal(fraction = 0.06, stageText = t('pushPreparing')) {
  $('#pushStageText').textContent = stageText;
  updatePushProgress(fraction, stageText);
  $('#pushOverlay').hidden = false;
}

function updatePushProgress(fraction, stageText) {
  const clamped = Math.max(0.04, Math.min(1, Number(fraction) || 0));
  $('#pushBarFill').style.transform = `scaleX(${clamped})`;
  $('#pushPercent').textContent = `${Math.round(clamped * 100)}%`;
  if (stageText) $('#pushStageText').textContent = stageText;
}

function hidePushModal() {
  $('#pushOverlay').hidden = true;
}

async function withGithubSpinner(fn) {
  app.ghFetching += 1;
  const el = $('#githubFetchIndicator');
  if (el) el.hidden = false;
  try {
    return await fn();
  } finally {
    app.ghFetching = Math.max(0, app.ghFetching - 1);
    if (el && app.ghFetching === 0) el.hidden = true;
  }
}

function showScreen(name) {
  $('#bootOverlay').hidden = name !== 'boot';
  $('#loginScreen').hidden = name !== 'login';
  $('#setupScreen').hidden = name !== 'setup';
  $('#appScreen').hidden = name !== 'app';
  $('#userBox').hidden = name === 'login' || name === 'boot';
}

function showPanel(name) {
  $$('.tab[data-panel]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.panel === name)));
  $$('.panel').forEach((p) => { p.hidden = p.id !== `panel-${name}`; });
  if (name === 'apps') refreshApps().catch((e) => notify(errorText(e), true));
  if (name === 'history') refreshHistory().catch((e) => notify(errorText(e), true));
  if (name === 'settings') renderSettings();
}

function errorText(err) {
  if (err instanceof GitHubError) {
    if (err.status === 401) return t('errBadToken');
    if (err.status === 403) return err.message.includes('Resource not accessible') ? t('errPermission') : t('errForbidden');
    if (err.status === 404) return t('errNotFound');
    return err.message || t('errGeneric', { status: err.status });
  }
  return err && err.message ? err.message : t('errUnknown');
}

function setupErrorText(err) {
  if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) return t('errWorkflowPerm');
  return errorText(err);
}

/* ============ ভাষা ড্রপডাউন পূরণ ============ */
function populateLanguages() {
  const sel = $('#langSelect');
  sel.replaceChildren();
  for (const code of LANGS) {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = LANG_NAMES[code] || code;
    sel.appendChild(opt);
  }
  sel.value = getLang();
}

/* ============ লগইন ও অটো প্রাইভেট রিপো ============ */
async function loadTemplate() {
  if (app.template) return app.template;
  const res = await fetch(new URL('template/build-apk.yml', document.baseURI), { cache: 'no-cache' });
  if (!res.ok) throw new Error(t('errSetupFail'));
  app.template = await res.text();
  return app.template;
}

async function ensureWorkflowInstalled() {
  const tpl = await loadTemplate();
  const existing = await app.gh.getContent(app.repo, WORKFLOW_PATH);
  if (existing) {
    const current = DEC.decode(base64ToBytes(existing.content));
    if (current === tpl) return;
  }
  try {
    if (!(await app.gh.getContent(app.repo, 'README.md'))) {
      await app.gh.putContent(
        app.repo,
        'README.md',
        ENC.encode('# GHbuilder Workspace\n\nPrivate repository managed by GHbuilder for building signed Android APKs.\n'),
        'GHbuilder: initialize workspace',
      );
    }
    await app.gh.putContent(
      app.repo,
      WORKFLOW_PATH,
      ENC.encode(tpl),
      'GHbuilder: install/update build workflow',
      existing?.sha,
    );
    notify(t('setupDone'));
  } catch (err) {
    if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) {
      throw new Error(t('errWorkflowPerm'));
    }
    throw err;
  }
}

async function connect(token, customRepo, remember) {
  const gh = createGitHub(token);
  const user = await gh.getUser();
  const targetRepo = customRepo || `${user.login}/${DEFAULT_BUILD_REPO}`;
  let info = await gh.getRepo(targetRepo);

  if (!info) {
    if (!customRepo || customRepo.toLowerCase().startsWith(`${user.login.toLowerCase()}/`)) {
      notify(t('creatingWorkspace'));
      const repoShortName = targetRepo.split('/')[1];
      info = await gh.createRepo(repoShortName);
    } else {
      throw new Error(t('errNotFound'));
    }
  }

  if (!info.permissions || !info.permissions.push) throw new Error(t('errPermission'));

  app.token = token;
  app.gh = gh;
  app.user = user;
  app.repo = info.full_name;
  app.branch = info.default_branch || 'main';
  saveSession({ token, repo: info.full_name }, remember);
}

async function afterConnect() {
  setBootStatus('settingUpWorkspace');
  showScreen('boot');
  await ensureWorkflowInstalled();
  enterApp();
}

function setSetupScreen(textKey, btnKey) {
  app.setupKey = { textKey, btnKey };
  $('#setupText').textContent = t(textKey);
  $('#setupBtn').textContent = t(btnKey);
  showScreen('setup');
}

async function runSetup(btn) {
  setBusy(btn, true);
  try {
    await ensureWorkflowInstalled();
    enterApp();
  } catch (err) {
    notify(setupErrorText(err), true);
  } finally {
    setBusy(btn, false);
  }
}

function enterApp() {
  $('#whoami').textContent = `@${app.user.login}`;
  $('#repoName').textContent = app.repo;
  showScreen('app');
  showPanel('build');
  loadRepoList().catch(() => undefined);
  refreshApps().catch(() => undefined);
}

/* ============ নতুন বিল্ড ফর্ম ============ */
function currentSource() {
  return $('#buildForm').querySelector('input[name="source"]:checked')?.value ?? 'website';
}

function currentSigningMode() {
  return $('#buildForm').querySelector('input[name="signingMode"]:checked')?.value ?? 'auto';
}

function currentOutputFormat() {
  const fmt = $('#buildForm').querySelector('input[name="outputFormat"]:checked')?.value ?? 'apk';
  return ['apk', 'aab', 'both'].includes(fmt) ? fmt : 'apk';
}

function syncSource() {
  const src = currentSource();
  $$('.source-group').forEach((g) => { g.hidden = g.dataset.source !== src; });
  if (src === 'github') loadRepoList().catch((e) => notify(errorText(e), true));
}

function syncSigning() {
  const mode = currentSigningMode();
  $('#customKeystoreBox').hidden = mode !== 'custom';
}

function fillSelect(sel, items, placeholderKey) {
  sel.replaceChildren();
  const first = document.createElement('option');
  first.value = '';
  first.textContent = t(placeholderKey);
  sel.appendChild(first);
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.value;
    opt.textContent = item.label;
    sel.appendChild(opt);
  }
  sel.disabled = items.length === 0;
}

async function loadRepoList() {
  if (!app.gh) return;
  if (!app.repoList) {
    app.repoList = await withGithubSpinner(() => app.gh.listRepos());
  }
  fillSelect($('#repoSelect'), app.repoList.map((r) => ({ value: r.full_name, label: r.full_name })), 'pickRepo');
}

function activeGithubRepo() {
  const pasted = parseGithubRepoRef($('#repoUrlInput').value);
  return pasted || $('#repoSelect').value || '';
}

async function onRepoChange(full) {
  fillSelect($('#branchSelect'), [], 'loading');
  fillSelect($('#folderSelect'), [], 'pickBranchFirst');
  if (!full) return;
  const branches = await withGithubSpinner(() => app.gh.listBranches(full));
  fillSelect($('#branchSelect'), branches.map((b) => ({ value: b.name, label: b.name })), 'pickBranch');
  if (branches.length > 0) {
    const def = branches.find((b) => b.name === 'main' || b.name === 'master') || branches[0];
    $('#branchSelect').value = def.name;
    await onBranchChange(full, def.name);
  }
}

async function onBranchChange(full, branch) {
  fillSelect($('#folderSelect'), [], 'loading');
  if (!full || !branch) return;
  const tree = await withGithubSpinner(() => app.gh.getTree(full, branch));
  app.tree = { key: `${full}@${branch}`, data: tree };
  const dirs = tree.tree.filter((x) => x.type === 'tree').map((x) => x.path).slice(0, 500);
  const items = ['', ...dirs].map((d) => ({ value: d, label: d || t('rootFolder') }));
  fillSelect($('#folderSelect'), items, 'pickFolder');
  $('#folderSelect').value = '';
}

async function fetchRepoFolder(full, branch, folder, onRepoProgress) {
  const key = `${full}@${branch}`;
  if (!app.tree || app.tree.key !== key) {
    app.tree = { key, data: await app.gh.getTree(full, branch) };
  }
  const tree = app.tree.data;
  if (tree.truncated) throw new Error(t('errTreeTruncated'));
  const prefix = folder ? `${folder}/` : '';
  const skipRe = /(^|\/)(node_modules|\.gradle|\.dart_tool|\.git|__MACOSX|\.idea\/caches)(\/|$)|(^|\/)build\/(intermediates|generated|tmp|kotlin|outputs)(\/|$)/;
  const blobs = tree.tree.filter((x) => {
    if (x.type !== 'blob' || !x.path.startsWith(prefix)) return false;
    const rel = x.path.slice(prefix.length);
    return rel && !skipRe.test(rel);
  });
  if (blobs.length === 0) throw new Error(t('errNoFilesFolder'));

  const files = new Map();
  const batchSize = 6;
  let fetched = 0;
  for (let i = 0; i < blobs.length; i += batchSize) {
    const batch = blobs.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (b) => {
        const rel = normalizeRepoPath(b.path.slice(prefix.length));
        if (!rel) return;
        const blob = await app.gh.getBlob(full, b.sha);
        files.set(rel, base64ToBytes(blob.content));
      }),
    );
    fetched += batch.length;
    if (onRepoProgress) onRepoProgress(fetched, blobs.length);
  }
  return files;
}

async function processIconFile(file) {
  if (!(file instanceof File) || file.size === 0) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('errIcon'));

  let drawn = false;
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      const side = Math.min(bmp.width, bmp.height);
      const sx = Math.max(0, (bmp.width - side) / 2);
      const sy = Math.max(0, (bmp.height - side) / 2);
      ctx.drawImage(bmp, sx, sy, side, side, 0, 0, size, size);
      bmp.close();
      drawn = true;
    } catch { /* fallback to Image element */ }
  }

  if (!drawn) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(t('errIcon')));
        el.src = url;
      });
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) throw new Error(t('errIcon'));
      const side = Math.min(w, h);
      const sx = Math.max(0, (w - side) / 2);
      const sy = Math.max(0, (h - side) / 2);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(t('errIcon'));
  return new Uint8Array(await blob.arrayBuffer());
}

function addBlobOrChunks(add, path, content) {
  const size = content instanceof Blob ? content.size : content.byteLength;
  if (size <= LIMITS.CHUNK_BYTES) {
    add.set(path, content);
    return;
  }
  const totalParts = Math.ceil(size / LIMITS.CHUNK_BYTES);
  for (let i = 0; i < totalParts; i += 1) {
    const start = i * LIMITS.CHUNK_BYTES;
    const end = Math.min(size, start + LIMITS.CHUNK_BYTES);
    const slice = content instanceof Blob ? content.slice(start, end) : content.subarray(start, end);
    const suffix = String(i).padStart(3, '0');
    add.set(`${path}.part${suffix}`, slice);
  }
}

function suggestPackageName(appName) {
  const clean = appName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const seg = clean && /^[a-z]/.test(clean) ? clean : `app_${clean || 'web'}`;
  return `com.ghbuilder.${seg.slice(0, 40)}`;
}

function bumpVersionName(vname) {
  const parts = String(vname || '1.0.0').split('.').map((n) => Number.parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[parts.length - 1] += 1;
  return parts.join('.');
}

function clearUpdateMode() {
  app.updatingApp = null;
  app.repackagingFrom = null;
  $('#updateBanner').hidden = true;
  $('#signLockedNote').hidden = true;
  $('#signingModeGroup').hidden = false;
  $('#packageName').readOnly = false;
}

function fillFormFromProfile(profile) {
  showPanel('build');

  const srcRadio = $('#buildForm').querySelector(`input[name="source"][value="${profile.source || 'website'}"]`);
  if (srcRadio) srcRadio.checked = true;
  syncSource();

  if (profile.url) $('#urlInput').value = profile.url;
  if (profile.source === 'html' && profile.html) $('#htmlInput').value = profile.html;
  if (profile.source === 'github' && profile.repo) {
    $('#repoUrlInput').value = `https://github.com/${profile.repo}`;
    onRepoChange(profile.repo).catch(() => undefined);
  }

  $('#appName').value = profile.appName || '';
  $('#packageName').value = profile.packageName || '';
  $('#packageName').dataset.touched = '1';
  if (profile.minSdk) $('#minSdk').value = String(profile.minSdk);

  const fmtVal = ['apk', 'aab', 'both'].includes(profile.outputFormat) ? profile.outputFormat : 'apk';
  const fmtRadio = $('#buildForm').querySelector(`input[name="outputFormat"][value="${fmtVal}"]`);
  if (fmtRadio) fmtRadio.checked = true;

  const perms = { ...DEFAULT_PERMISSIONS, ...(profile.permissions || {}) };
  const form = $('#buildForm');
  form.querySelector('input[name="permInternet"]').checked = Boolean(perms.internet);
  form.querySelector('input[name="permCamera"]').checked = Boolean(perms.camera);
  form.querySelector('input[name="permMic"]').checked = Boolean(perms.microphone);
  form.querySelector('input[name="permLocation"]').checked = Boolean(perms.location);
  form.querySelector('input[name="permStorage"]').checked = Boolean(perms.storage);
  form.querySelector('input[name="permNotifications"]').checked = Boolean(perms.notifications);

  $('#themeColor').value = normalizeHexColor(profile.themeColor);
  $('#pullRefreshBox').checked = profile.pullToRefresh !== false;
  $('#fullscreenBox').checked = Boolean(profile.fullscreen);
}

function enterUpdateMode(profile) {
  app.updatingApp = profile;
  app.repackagingFrom = null;
  fillFormFromProfile(profile);

  const nextCode = (Number(profile.versionCode) || 1) + 1;
  $('#updateBannerText').textContent = t('updatingNotice', { name: profile.appName, code: nextCode });
  $('#updateBanner').hidden = false;

  $('#packageName').readOnly = true;
  $('#versionName').value = bumpVersionName(profile.versionName || '1.0.0');
  $('#versionCode').value = String(nextCode);

  // সংরক্ষিত কী পুনর্ব্যবহার — ২য় বার কী দিতে হবে না
  if (profile.hasSavedKey) {
    const autoRadio = $('#buildForm').querySelector('input[name="signingMode"][value="auto"]');
    if (autoRadio) autoRadio.checked = true;
    syncSigning();
    $('#signingModeGroup').hidden = true;
    $('#signLockedNote').textContent = t('signLockedNote', { pkg: profile.packageName });
    $('#signLockedNote').hidden = false;
  }

  $('#buildForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function enterRepackageMode(profile) {
  app.updatingApp = null;
  app.repackagingFrom = profile.packageName || null;
  fillFormFromProfile(profile);

  const sameCode = Number(profile.versionCode) || 1;
  $('#updateBannerText').textContent = t('repackNotice', { name: profile.appName || profile.packageName, code: sameCode });
  $('#updateBanner').hidden = false;

  $('#packageName').readOnly = false;
  $('#versionName').value = profile.versionName || '1.0.0';
  $('#versionCode').value = String(sameCode);

  $('#signLockedNote').hidden = true;
  $('#signingModeGroup').hidden = false;

  $('#packageName').scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => {
    $('#packageName').focus();
    $('#packageName').select();
  }, 180);
}

async function collectValues(form) {
  const fd = new FormData(form);
  const appName = String(fd.get('appName') || '').trim();
  let packageName = String(fd.get('packageName') || '').trim();
  if (!packageName && appName) packageName = suggestPackageName(appName);
  const versionName = String(fd.get('versionName') || '').trim().replace(/^v(?=\d)/i, '');
  const versionCode = normalizeVersionCode(fd.get('versionCode'));
  const signingMode = app.updatingApp?.hasSavedKey ? 'auto' : currentSigningMode();
  const outputFormat = currentOutputFormat();

  const v = {
    source: currentSource(),
    url: normalizeWebsiteUrl(String(fd.get('url') || '')),
    html: String(fd.get('html') || ''),
    repo: activeGithubRepo(),
    branch: String(fd.get('branch') || ''),
    folder: String(fd.get('folder') || ''),
    appName,
    packageName,
    versionName,
    versionCode,
    minSdk: Number(fd.get('minSdk')),
    permissions: {
      internet: form.querySelector('input[name="permInternet"]').checked,
      camera: form.querySelector('input[name="permCamera"]').checked,
      microphone: form.querySelector('input[name="permMic"]').checked,
      location: form.querySelector('input[name="permLocation"]').checked,
      storage: form.querySelector('input[name="permStorage"]').checked,
      notifications: form.querySelector('input[name="permNotifications"]').checked,
    },
    themeColor: normalizeHexColor(fd.get('themeColor')),
    pullToRefresh: Boolean(form.querySelector('input[name="pullToRefresh"]').checked),
    fullscreen: Boolean(form.querySelector('input[name="fullscreen"]').checked),
    outputFormat,
    signingMode,
    keystoreBytes: null,
    keystorePass: String(fd.get('keystorePass') || ''),
    keyAlias: String(fd.get('keyAlias') || '').trim(),
    keyPass: String(fd.get('keyPass') || ''),
  };

  if (!v.appName || v.appName.length > 40) throw new Error(t('errAppName'));
  if (!isValidPackageName(v.packageName)) throw new Error(t('errPackage'));
  if (!VERSION_RE.test(v.versionName)) throw new Error(t('errVersion'));
  if (!v.versionCode) throw new Error(t('errVersionCode'));
  if (!ALLOWED_MIN_SDK.includes(v.minSdk)) throw new Error(t('errMinSdk'));

  if (v.source === 'website' && !isValidWebsiteUrl(v.url)) throw new Error(t('errUrl'));
  if (v.source === 'html' && !v.html.trim()) throw new Error(t('errHtmlEmpty'));
  if (v.source === 'zip') {
    const file = fd.get('archive');
    if (!(file instanceof File) || file.size === 0) throw new Error(t('errZipMissing'));
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!isZip(head)) throw new Error(t('errZipInvalid'));
    v.archiveFile = file;
  }
  if (v.source === 'github') {
    if (!REPO_RE.test(v.repo)) throw new Error(t('errRepoSelect'));
    if (!isSafeBranch(v.branch)) throw new Error(t('errBranchSelect'));
    if (v.folder && !normalizeRepoPath(v.folder)) throw new Error(t('errFolder'));
  }

  if (v.signingMode === 'custom') {
    const ksFile = fd.get('keystoreFile');
    if (!(ksFile instanceof File) || ksFile.size === 0) throw new Error(t('errKeystoreMissing'));
    if (!v.keystorePass || !v.keyAlias || !v.keyPass) throw new Error(t('errKeystoreFields'));
    v.keystoreBytes = new Uint8Array(await ksFile.arrayBuffer());
  }

  v.icon = await processIconFile(fd.get('icon'));
  return v;
}

function isNativeProjectMap(files) {
  for (const [key, bytes] of files) {
    const base = key.split('/').pop();
    if (base === 'build.gradle' || base === 'build.gradle.kts' || base === 'settings.gradle' || base === 'settings.gradle.kts') {
      return true;
    }
    if (base === 'pubspec.yaml' && DEC.decode(bytes).includes('flutter:')) {
      return true;
    }
  }
  return false;
}

async function startBuild(v) {
  const id = crypto.randomUUID();
  const runLabel = makeRunLabel(v.packageName, v.versionCode, id);
  const dir = `builds/${id}`;
  let webFiles = new Map();
  let startUrl = null;
  const add = new Map();
  let nativeFiles = null;

  updatePushProgress(0.12, t('pushPreparing'));

  if (v.source === 'website') startUrl = v.url;
  if (v.source === 'html') {
    const htmlBytes = ENC.encode(v.html);
    if (htmlBytes.byteLength <= LIMITS.CHUNK_BYTES) {
      webFiles.set('index.html', htmlBytes);
    } else {
      addBlobOrChunks(add, `${dir}/app/src/main/assets/www/index.html`, htmlBytes);
    }
  }
  if (v.source === 'zip') addBlobOrChunks(add, `${dir}/source.zip`, v.archiveFile);
  if (v.source === 'github') {
    const repoFiles = await fetchRepoFolder(v.repo, v.branch, normalizeRepoPath(v.folder) ?? '', (done, total) => {
      updatePushProgress(0.12 + (done / Math.max(1, total)) * 0.22, t('loadingRepos'));
    });
    if (isNativeProjectMap(repoFiles)) {
      nativeFiles = repoFiles;
    } else {
      webFiles = repoFiles;
    }
  }

  if (nativeFiles) {
    for (const [path, content] of nativeFiles) {
      addBlobOrChunks(add, `${dir}/${path}`, content);
    }
  } else {
    const smallWebFiles = new Map();
    const largeWebFiles = new Map();
    for (const [path, content] of webFiles) {
      if (content.byteLength > LIMITS.CHUNK_BYTES) largeWebFiles.set(path, content);
      else smallWebFiles.set(path, content);
    }
    const project = generateProject(
      {
        appName: v.appName,
        packageName: v.packageName,
        versionName: v.versionName,
        versionCode: v.versionCode,
        minSdk: v.minSdk,
        startUrl,
        icon: v.icon,
        permissions: v.permissions,
        themeColor: v.themeColor,
        fullscreen: v.fullscreen,
        pullToRefresh: v.pullToRefresh,
      },
      smallWebFiles,
    );
    for (const [path, content] of project) addBlobOrChunks(add, `${dir}/${path}`, content);
    for (const [path, content] of largeWebFiles) addBlobOrChunks(add, `${dir}/app/src/main/assets/www/${path}`, content);
  }

  // সাইনিং ও অ্যাপ মেটাডাটা যোগ (GitHub Actions নিরাপদে .ghbuilder/ এ সেভ করবে)
  const appProfile = {
    appName: v.appName,
    packageName: v.packageName,
    versionName: v.versionName,
    versionCode: v.versionCode,
    minSdk: v.minSdk,
    source: v.source,
    url: v.source === 'website' ? v.url : '',
    html: (v.source === 'html' && v.html.length <= 100000) ? v.html : '',
    repo: v.source === 'github' ? v.repo : '',
    branch: v.source === 'github' ? v.branch : '',
    folder: v.source === 'github' ? v.folder : '',
    permissions: v.permissions,
    themeColor: v.themeColor,
    fullscreen: v.fullscreen,
    pullToRefresh: v.pullToRefresh,
    outputFormat: v.outputFormat,
    hasSavedKey: true,
    lastBuildId: id,
    runLabel,
    updatedAt: new Date().toISOString(),
  };

  add.set(`${dir}/.ghbuilder-meta.json`, ENC.encode(JSON.stringify({
    packageName: v.packageName,
    outputFormat: v.outputFormat,
    forcePackageName: (app.repackagingFrom && v.packageName !== app.repackagingFrom) ? v.packageName : '',
    signingMode: v.signingMode,
    runLabel,
    profile: appProfile,
  })));

  if (v.signingMode === 'custom' && v.keystoreBytes) {
    add.set(`${dir}/.ghbuilder-sign/release.jks`, v.keystoreBytes);
    add.set(`${dir}/.ghbuilder-sign/creds.json`, ENC.encode(JSON.stringify({
      storePassword: v.keystorePass,
      keyAlias: v.keyAlias,
      keyPassword: v.keyPass,
    })));
  }

  const baseFraction = v.source === 'github' ? 0.35 : 0.18;
  updatePushProgress(baseFraction, t('pushUploading', { done: 0, total: add.size }));

  await app.gh.commitFiles(app.repo, app.branch, {
    add,
    message: `build ${runLabel}`,
    onProgress: (done, total, stage) => {
      if (stage === 'commit') {
        updatePushProgress(0.90, t('pushCommit'));
      } else {
        const span = 0.88 - baseFraction;
        updatePushProgress(baseFraction + (done / Math.max(1, total)) * span, t('pushUploading', { done, total }));
      }
    },
  });

  updatePushProgress(0.95, t('pushCommit'));
  await app.gh.dispatch(app.repo, app.branch, id, runLabel);
  updatePushProgress(1, t('buildStarted'));

  saveLocalApp(appProfile);
  rememberBuild(id, {
    appName: v.appName,
    packageName: v.packageName,
    versionCode: v.versionCode,
    versionName: v.versionName,
    sourceType: v.source,
    runLabel,
    createdAt: new Date().toISOString(),
  });
  return { id, runLabel };
}

function matchesRun(run, id, runLabel) {
  const title = String(run.display_title || '');
  const shortTag = id.replace(/-/g, '').slice(0, 6);
  return title === `build-${id}` || (runLabel && title === runLabel) || title.endsWith(`-${shortTag}`);
}

function watchBuild(id, runLabel) {
  if (app.polls.has(id)) return;
  let tries = 0;
  const poll = async () => {
    tries += 1;
    try {
      const runs = await app.gh.listRuns(app.repo);
      const run = runs.find((r) => matchesRun(r, id, runLabel));
      if (run && run.status === 'completed') {
        app.polls.delete(id);
        const ok = run.conclusion === 'success';
        notify(ok ? t('buildOk') : t('buildFail'), !ok);
        if (!$('#panel-history').hidden) await refreshHistory();
        if (!$('#panel-apps').hidden) await refreshApps();
        return;
      }
      if (!$('#panel-history').hidden) await refreshHistory();
    } catch { /* পরের tick-এ আবার চেষ্টা */ }
    if (tries >= 260) {
      app.polls.delete(id);
      return;
    }
    const delay = tries <= 10 ? 3000 : 8000;
    app.polls.set(id, setTimeout(poll, delay));
  };
  app.polls.set(id, setTimeout(poll, 3000));
}

/* ============ আমার অ্যাপস ============ */
async function refreshApps() {
  if (!app.gh || !app.repo) return;
  const sk = $('#appsSkeleton');
  const showSk = $('#appsList').childElementCount === 0;
  if (showSk && sk) {
    sk.hidden = false;
    $('#appsEmpty').hidden = true;
  }
  try {
    const [dirEntries, releases] = await Promise.all([
      app.gh.listDir(app.repo, '.ghbuilder/apps'),
      app.gh.listReleases(app.repo),
    ]);

    const byPkg = { ...readLocalApps() };
    const jsonEntries = dirEntries.filter((x) => x.type === 'file' && x.name.endsWith('.json'));

    await Promise.all(
      jsonEntries.map(async (entry) => {
        try {
          const file = await app.gh.getContent(app.repo, entry.path);
          if (file?.content) {
            const parsed = JSON.parse(DEC.decode(base64ToBytes(file.content)));
            if (parsed?.packageName) {
              const prev = byPkg[parsed.packageName];
              if (!prev || String(parsed.updatedAt || '') >= String(prev.updatedAt || '')) {
                byPkg[parsed.packageName] = parsed;
              }
            }
          }
        } catch { /* ignore */ }
      }),
    );

    const releaseByTag = new Map();
    for (const rel of releases) {
      if (!String(rel.tag_name || '').startsWith('build-')) continue;
      const assets = rel.assets || [];
      const apk = assets.find((a) => a.name.endsWith('.apk') && SAFE_LINK.test(a.browser_download_url));
      const aab = assets.find((a) => a.name.endsWith('.aab') && SAFE_LINK.test(a.browser_download_url));
      if (apk || aab) {
        releaseByTag.set(rel.tag_name.slice(6), {
          apk: apk ? apk.browser_download_url : null,
          aab: aab ? aab.browser_download_url : null,
        });
      }
    }

    const apps = Object.values(byPkg).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    app.apps = apps;
    renderApps(apps, releaseByTag);
  } finally {
    if (sk) sk.hidden = true;
  }
}

function renderApps(apps, releaseByTag) {
  const list = $('#appsList');
  list.replaceChildren();
  $('#appsEmpty').hidden = apps.length > 0;

  for (const item of apps) {
    const li = document.createElement('li');
    li.className = 'build-item';

    const top = document.createElement('div');
    top.className = 'build-top';
    const titleWrap = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'build-name';
    name.textContent = item.appName || item.packageName;
    const pkg = document.createElement('div');
    pkg.className = 'build-meta';
    pkg.textContent = item.packageName;
    titleWrap.append(name, pkg);

    const badge = document.createElement('span');
    badge.className = 'status-tag ok';
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const badgeLabel = document.createElement('span');
    badgeLabel.textContent = t('signedKeyBadge');
    badge.append(dot, badgeLabel);
    top.append(titleWrap, badge);

    const meta = document.createElement('div');
    meta.className = 'build-meta tabular-num';
    meta.textContent = t('versionMeta', { vname: item.versionName || '1.0.0', vcode: item.versionCode || 1 });

    const actions = document.createElement('div');
    actions.className = 'build-actions';

    const updateBtn = document.createElement('button');
    updateBtn.type = 'button';
    updateBtn.className = 'btn btn-primary';
    updateBtn.textContent = t('updateAppBtn', { next: (Number(item.versionCode) || 1) + 1 });
    updateBtn.addEventListener('click', () => enterUpdateMode(item));
    actions.appendChild(updateBtn);

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'btn';
    renameBtn.textContent = t('changePkgBtn');
    renameBtn.addEventListener('click', () => enterRepackageMode(item));
    actions.appendChild(renameBtn);

    const relAssets = item.lastBuildId ? releaseByTag.get(item.lastBuildId) : null;
    if (relAssets?.apk) {
      const a = document.createElement('a');
      a.className = 'btn';
      a.href = relAssets.apk;
      a.textContent = t('downloadApk');
      actions.appendChild(a);
    }
    if (relAssets?.aab) {
      const a = document.createElement('a');
      a.className = 'btn';
      a.href = relAssets.aab;
      a.textContent = t('downloadAab');
      actions.appendChild(a);
    }

    const keyBtn = document.createElement('button');
    keyBtn.type = 'button';
    keyBtn.className = 'btn key-btn';
    keyBtn.title = t('ksModalTitle');
    keyBtn.setAttribute('aria-label', `${t('ksModalTitle')} — ${item.appName || item.packageName}`);
    const svgNs = 'http://www.w3.org/2000/svg';
    const keySvg = document.createElementNS(svgNs, 'svg');
    keySvg.setAttribute('viewBox', '0 0 24 24');
    keySvg.setAttribute('width', '17');
    keySvg.setAttribute('height', '17');
    keySvg.setAttribute('fill', 'none');
    keySvg.setAttribute('stroke', 'currentColor');
    keySvg.setAttribute('stroke-width', '2');
    keySvg.setAttribute('stroke-linecap', 'round');
    keySvg.setAttribute('stroke-linejoin', 'round');
    keySvg.setAttribute('aria-hidden', 'true');
    const c = document.createElementNS(svgNs, 'circle');
    c.setAttribute('cx', '7.5');
    c.setAttribute('cy', '15.5');
    c.setAttribute('r', '4.5');
    const p1 = document.createElementNS(svgNs, 'path');
    p1.setAttribute('d', 'm21 2-9.6 9.6');
    const p2 = document.createElementNS(svgNs, 'path');
    p2.setAttribute('d', 'm15.5 7.5 3 3L22 7l-3-3');
    keySvg.append(c, p1, p2);
    const keyLbl = document.createElement('span');
    keyLbl.textContent = t('keystoreBtn');
    keyBtn.append(keySvg, keyLbl);
    keyBtn.addEventListener('click', () => openKeystoreModal(item));
    actions.appendChild(keyBtn);

    li.append(top, meta, actions);
    list.appendChild(li);
  }
}

/* ============ কী-স্টোর ব্যাকআপ মডাল ============ */
function safePkgSlug(pkg) {
  return String(pkg || '').replace(/[^A-Za-z0-9._-]+/g, '_') || 'default_app';
}

function setSecretRow(elId, value) {
  const el = $(`#${elId}`);
  if (!el) return;
  el.dataset.value = value || '';
  el.dataset.shown = '0';
  el.textContent = value ? '••••••••' : '—';
  const btn = document.querySelector(`[data-ks-toggle="${elId}"]`);
  if (btn) btn.textContent = t('ksShow');
}

function closeKeystoreModal() {
  const overlay = $('#keystoreOverlay');
  if (overlay) overlay.hidden = true;
  app.activeKeystore = null;
}

async function readRepoBytes(path) {
  const file = await app.gh.getContent(app.repo, path);
  if (!file) return null;
  if (file.content) return base64ToBytes(file.content);
  if (file.sha) {
    const blob = await app.gh.getBlob(app.repo, file.sha);
    if (blob?.content) return base64ToBytes(blob.content);
  }
  return null;
}

async function openKeystoreModal(item) {
  if (!app.gh || !app.repo || !item?.packageName) return;
  const overlay = $('#keystoreOverlay');
  const loading = $('#ksLoading');
  const empty = $('#ksEmptyMsg');
  const details = $('#ksDetails');
  const meta = $('#ksAppMeta');
  if (!overlay) return;

  const safePkg = safePkgSlug(item.packageName);
  app.activeKeystore = null;
  meta.textContent = [item.appName, item.packageName].filter(Boolean).join(' · ');
  loading.hidden = false;
  empty.hidden = true;
  details.hidden = true;
  overlay.hidden = false;

  try {
    const [jksBytes, credsBytes] = await Promise.all([
      readRepoBytes(`.ghbuilder/keys/${safePkg}.jks`),
      readRepoBytes(`.ghbuilder/keys/${safePkg}.json`),
    ]);

    if (!jksBytes || !credsBytes) {
      empty.textContent = t('ksNotFound');
      empty.hidden = false;
      return;
    }

    const creds = JSON.parse(DEC.decode(credsBytes));
    app.activeKeystore = {
      safePkg,
      bytes: jksBytes,
      storePassword: String(creds.storePassword || ''),
      keyAlias: String(creds.keyAlias || ''),
      keyPassword: String(creds.keyPassword || ''),
    };

    setSecretRow('ksStorePassVal', app.activeKeystore.storePassword);
    setSecretRow('ksKeyPassVal', app.activeKeystore.keyPassword);
    $('#ksKeyAliasVal').textContent = app.activeKeystore.keyAlias || '—';
    details.hidden = false;
  } catch (err) {
    empty.textContent = errorText(err);
    empty.hidden = false;
  } finally {
    loading.hidden = true;
  }
}

async function copyText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/* ============ বিল্ড ইতিহাস ============ */
async function refreshHistory() {
  const sk = $('#historySkeleton');
  const showSk = $('#historyList').childElementCount === 0;
  if (showSk && sk) {
    sk.hidden = false;
    $('#historyEmpty').hidden = true;
  }
  try {
    const [runs, releases] = await Promise.all([app.gh.listRuns(app.repo), app.gh.listReleases(app.repo)]);
    const byTag = new Map();
    const byTitle = new Map();
    for (const rel of releases) {
      if (!String(rel.tag_name || '').startsWith('build-')) continue;
      const assets = rel.assets || [];
      const apk = assets.find((a) => a.name.endsWith('.apk') && SAFE_LINK.test(a.browser_download_url));
      const aab = assets.find((a) => a.name.endsWith('.aab') && SAFE_LINK.test(a.browser_download_url));
      if (apk || aab) {
        const entry = {
          apk: apk ? apk.browser_download_url : null,
          aab: aab ? aab.browser_download_url : null,
        };
        byTag.set(rel.tag_name.slice(6), entry);
        if (rel.name) byTitle.set(rel.name, entry);
      }
    }
    const meta = readMeta();
    const seenTags = new Set();
    const items = runs
      .filter((r) => {
        const title = String(r.display_title || '');
        return /^build-[0-9a-f-]{36}$/.test(title) || /-v\d+-[0-9a-f]{6}$/i.test(title);
      })
      .map((r) => {
        const title = String(r.display_title || '');
        let matchedId = null;
        let matchedMeta = null;
        if (title.startsWith('build-')) {
          matchedId = title.slice(6);
          matchedMeta = meta[matchedId] ?? null;
        } else {
          const suffix = title.slice(-6).toLowerCase();
          for (const [mid, minfo] of Object.entries(meta)) {
            if (minfo.runLabel === title || mid.replace(/-/g, '').startsWith(suffix)) {
              matchedId = mid;
              matchedMeta = minfo;
              break;
            }
          }
        }
        if (matchedId) seenTags.add(matchedId);
        seenTags.add(title);
        const dlEntry = (matchedId ? byTag.get(matchedId) : null) ?? byTitle.get(title) ?? null;
        return {
          id: matchedId || title,
          runId: r.id,
          name: matchedMeta?.appName ?? (title.startsWith('build-') ? null : title),
          source: matchedMeta?.sourceType ?? '',
          createdAt: r.created_at,
          status: r.status,
          conclusion: r.conclusion,
          failedStep: null,
          logUrl: SAFE_LINK.test(r.html_url) ? r.html_url : null,
          downloadApk: dlEntry?.apk ?? null,
          downloadAab: dlEntry?.aab ?? null,
        };
      });

    const cutoff = Date.now() - 10 * 60 * 1000;
    for (const [id, info] of Object.entries(meta)) {
      if (seenTags.has(id) || (info.runLabel && seenTags.has(info.runLabel))) continue;
      const ts = info?.createdAt ? Date.parse(info.createdAt) : 0;
      if (ts >= cutoff) {
        items.unshift({
          id,
          runId: null,
          name: info.appName ?? info.runLabel ?? null,
          source: info.sourceType ?? '',
          createdAt: info.createdAt,
          status: 'queued_local',
          conclusion: null,
          failedStep: null,
          logUrl: `https://github.com/${app.repo}/actions`,
          downloadApk: null,
          downloadAab: null,
        });
      }
    }

    const recentFailed = items.filter((it) => it.runId && it.status === 'completed' && it.conclusion !== 'success').slice(0, 3);
    await Promise.all(
      recentFailed.map(async (it) => {
        const jobs = await app.gh.listRunJobs(app.repo, it.runId);
        for (const job of jobs) {
          const bad = (job.steps || []).find((s) => s.conclusion === 'failure');
          if (bad?.name) {
            it.failedStep = bad.name;
            break;
          }
        }
      }),
    );

    renderHistory(items);
  } finally {
    if (sk) sk.hidden = true;
  }
}

const SOURCE_KEYS = { website: 'srcLabelWebsite', html: 'srcLabelHtml', zip: 'srcLabelZip', github: 'srcLabelGithub' };

function statusOf(item) {
  if (item.status === 'queued_local') return [t('statusQueued'), 'warn is-live'];
  if (item.status !== 'completed') return [t('statusRunning'), 'warn is-live'];
  if (item.conclusion === 'success') return [t('statusDone'), 'ok'];
  return [t('statusFailed'), 'bad'];
}

function renderHistory(items) {
  const list = $('#historyList');
  list.replaceChildren();
  $('#historyEmpty').hidden = items.length > 0;
  const locale = getLang() === 'bn' ? 'bn-BD' : 'en-US';

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'build-item';

    const top = document.createElement('div');
    top.className = 'build-top';
    const name = document.createElement('div');
    name.className = 'build-name';
    name.textContent = item.name ?? t('unknownApp');
    const [label, tone] = statusOf(item);
    const statusEl = document.createElement('span');
    statusEl.className = `status-tag ${tone}`;
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const statusLabel = document.createElement('span');
    statusLabel.textContent = label;
    statusEl.append(dot, statusLabel);
    top.append(name, statusEl);

    const meta = document.createElement('div');
    meta.className = 'build-meta tabular-num';
    const when = item.createdAt ? new Date(item.createdAt).toLocaleString(locale) : '';
    const src = SOURCE_KEYS[item.source] ? t(SOURCE_KEYS[item.source]) : '';
    meta.textContent = [src, when].filter(Boolean).join(' · ');

    li.append(top, meta);

    if (item.status === 'queued_local' || item.status !== 'completed') {
      const liveBar = document.createElement('div');
      liveBar.className = 'live-bar';
      liveBar.setAttribute('aria-hidden', 'true');
      const liveFill = document.createElement('span');
      liveFill.className = 'live-bar-fill';
      liveBar.appendChild(liveFill);
      const eta = document.createElement('p');
      eta.className = 'hint';
      eta.textContent = t('runningEtaHint');
      li.append(liveBar, eta);
    }

    if (item.failedStep) {
      const errP = document.createElement('p');
      errP.className = 'build-err';
      errP.textContent = t('failedAtStep', { step: item.failedStep });
      li.appendChild(errP);
    }

    const actions = document.createElement('div');
    actions.className = 'build-actions';
    if (item.downloadApk) {
      const a = document.createElement('a');
      a.className = 'btn btn-primary';
      a.href = item.downloadApk;
      a.textContent = t('downloadApk');
      actions.appendChild(a);
    }
    if (item.downloadAab) {
      const a = document.createElement('a');
      a.className = item.downloadApk ? 'btn' : 'btn btn-primary';
      a.href = item.downloadAab;
      a.textContent = t('downloadAab');
      actions.appendChild(a);
    }
    if (item.logUrl) {
      const a = document.createElement('a');
      a.className = 'btn';
      a.href = item.logUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = t('buildLog');
      actions.appendChild(a);
    }
    if (actions.childElementCount > 0) li.appendChild(actions);

    if (item.downloadApk || item.downloadAab) {
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = t('downloadHint');
      li.appendChild(hint);
    }
    list.appendChild(li);
  }
}

/* ============ সেটিংস ============ */
function renderSettings() {
  $('#settingsUser').textContent = app.user ? `@${app.user.login}` : '';
  $('#settingsRepo').textContent = app.repo ?? '';
}

function logout() {
  clearSession();
  closeKeystoreModal();
  for (const timer of app.polls.values()) clearTimeout(timer);
  app.polls.clear();
  Object.assign(app, { token: null, gh: null, repo: null, user: null, repoList: null, tree: null, apps: [], updatingApp: null, repackagingFrom: null, activeKeystore: null });
  $('#tokenInput').value = '';
  clearUpdateMode();
  showScreen('login');
}

/* ============ ইভেন্ট ============ */
populateLanguages();
$('#langSelect').addEventListener('change', (e) => {
  if (!LANGS.includes(e.target.value)) return;
  setLang(e.target.value);
  if (app.setupKey) setSetupScreen(app.setupKey.textKey, app.setupKey.btnKey);
  if (!$('#panel-apps').hidden) refreshApps().catch(() => undefined);
  if (!$('#panel-history').hidden) refreshHistory().catch(() => undefined);
  if (!$('#panel-settings').hidden) renderSettings();
});

function normalizeRepoInput(raw) {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = $('#tokenInput').value.trim();
  const customRepo = normalizeRepoInput($('#repoInput').value);
  $('#repoInput').value = customRepo;
  const remember = $('#rememberBox').checked;
  $('#loginError').textContent = '';
  if (!token) return ($('#loginError').textContent = t('enterToken'));
  if (customRepo && !REPO_RE.test(customRepo)) return ($('#loginError').textContent = t('enterRepo'));
  const btn = e.submitter ?? e.target.querySelector('button');
  setBusy(btn, true);
  try {
    await connect(token, customRepo, remember);
    $('#tokenInput').value = '';
    await afterConnect();
  } catch (err) {
    app.token = null;
    showScreen('login');
    $('#loginError').textContent = errorText(err);
  } finally {
    setBusy(btn, false);
  }
});

$('#setupBtn').addEventListener('click', (e) => runSetup(e.currentTarget));
$('#setupCancel').addEventListener('click', logout);

$('#brandReload')?.addEventListener('click', () => window.location.reload());
$$('.tab[data-panel]').forEach((tab) => tab.addEventListener('click', () => showPanel(tab.dataset.panel)));
$('#logoutBtn').addEventListener('click', logout);
$('#forgetBtn').addEventListener('click', () => { logout(); notify(t('forgotNotice')); });

$$('#buildForm input[name="source"]').forEach((r) => r.addEventListener('change', syncSource));
$$('#buildForm input[name="signingMode"]').forEach((r) => r.addEventListener('change', syncSigning));
$('#cancelUpdateBtn').addEventListener('click', clearUpdateMode);

$('#repoSelect').addEventListener('change', (e) => {
  if (e.target.value) $('#repoUrlInput').value = '';
  onRepoChange(e.target.value).catch((err) => notify(errorText(err), true));
});
$('#repoUrlInput').addEventListener('change', (e) => {
  const parsed = parseGithubRepoRef(e.target.value);
  if (parsed) {
    $('#repoSelect').value = '';
    onRepoChange(parsed).catch((err) => notify(errorText(err), true));
  }
});
$('#branchSelect').addEventListener('change', (e) => onBranchChange(activeGithubRepo(), e.target.value).catch((err) => notify(errorText(err), true)));

$('#packageName').addEventListener('input', () => {
  $('#packageName').dataset.touched = $('#packageName').value.trim() ? '1' : '';
});
$('#appName').addEventListener('input', () => {
  const pkg = $('#packageName');
  if (!pkg.dataset.touched && !pkg.readOnly) {
    const val = $('#appName').value.trim();
    pkg.value = val ? suggestPackageName(val) : '';
  }
});

$('#buildForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#buildError');
  err.textContent = '';
  const btn = $('#buildSubmit');
  setBusy(btn, true);
  try {
    const v = await collectValues(e.target);
    showPushModal(0.06, t('pushPreparing'));
    const { id, runLabel } = await startBuild(v);
    await new Promise((r) => setTimeout(r, 260));
    hidePushModal();
    e.target.reset();
    clearUpdateMode();
    delete $('#packageName').dataset.touched;
    $('#versionName').value = '1.0.0';
    $('#versionCode').value = '1';
    $('#themeColor').value = '#2563eb';
    $('#pullRefreshBox').checked = true;
    e.target.querySelector('input[name="permInternet"]').checked = true;
    syncSource();
    syncSigning();
    notify(t('buildStarted'));
    showPanel('history');
    watchBuild(id, runLabel);
  } catch (error) {
    hidePushModal();
    const msg = errorText(error);
    err.textContent = msg;
    notify(msg, true);
    err.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } finally {
    hidePushModal();
    setBusy(btn, false);
  }
});

$('#refreshApps').addEventListener('click', () => refreshApps().catch((e) => notify(errorText(e), true)));
$('#refreshHistory').addEventListener('click', () => refreshHistory().catch((e) => notify(errorText(e), true)));

$('#ksCloseBtn')?.addEventListener('click', closeKeystoreModal);
$('#keystoreOverlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeKeystoreModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#keystoreOverlay')?.hidden) closeKeystoreModal();
});
$('#ksDownloadBtn')?.addEventListener('click', () => {
  if (!app.activeKeystore?.bytes) return;
  const blob = new Blob([app.activeKeystore.bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${app.activeKeystore.safePkg}.jks`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$$('[data-ks-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = $(`#${btn.dataset.ksToggle}`);
    if (!target) return;
    const shown = target.dataset.shown === '1';
    target.dataset.shown = shown ? '0' : '1';
    target.textContent = shown ? '••••••••' : (target.dataset.value || '—');
    btn.textContent = shown ? t('ksShow') : t('ksHide');
  });
});
$$('[data-ks-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const field = btn.dataset.ksCopy;
    const val = app.activeKeystore?.[field] || '';
    if (!val) return;
    if (await copyText(val)) notify(t('ksCopied'));
  });
});

/* ============ শুরু ============ */
applyStatic();

async function boot() {
  const session = readSession();
  if (!session?.token || !session?.repo) {
    showScreen('login');
    return;
  }
  setBootStatus('connectingGitHub');
  showScreen('boot');
  try {
    const gh = createGitHub(session.token);
    const user = await gh.getUser();
    const info = await gh.getRepo(session.repo);
    if (!info) throw new Error(t('errNotFound'));
    app.token = session.token;
    app.gh = gh;
    app.user = user;
    app.repo = info.full_name;
    app.branch = info.default_branch || 'main';
    await afterConnect();
  } catch (err) {
    clearSession();
    showScreen('login');
    $('#loginError').textContent = t('previousFailed', { error: errorText(err) });
  }
}

boot();
