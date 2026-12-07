/* GHbuilder Project-First Studio Panel — Zero inline scripts, strict DOM escaping via textContent. */
import { createGitHub, base64ToBytes, GitHubError } from './github.js?v=13';
import { generateProject } from './android.js?v=13';
import { getLang, setLang, t, applyStatic, LANGS, LANG_NAMES } from './i18n.js?v=13';
import {
  HTML_STARTER_TEMPLATES,
  drawAdaptiveIconCanvas,
  drawFeatureGraphicCanvas,
  generateAppAdsTxt,
  generateAssetLinksJson,
  generatePrivacyPolicy,
  renderQrSvgElement,
} from './studio-kit.js?v=13';
import {
  ADMOB_APP_RE,
  ADMOB_UNIT_RE,
  ALLOWED_MIN_SDK,
  ARCHIVE_RETENTION_DAYS,
  DEFAULT_PERMISSIONS,
  LIMITS,
  REPO_RE,
  VERSION_RE,
  getArchiveStatus,
  isSafeBranch,
  isValidPackageName,
  isValidWebsiteUrl,
  isZip,
  makeProjectSlug,
  makeRunLabel,
  normalizeBottomTabs,
  normalizeDeepLinkHost,
  normalizeDeepLinkScheme,
  normalizeHexColor,
  normalizeOrientation,
  normalizeRepoPath,
  normalizeVersionCode,
  normalizeWebsiteUrl,
  parseGithubRepoRef,
  partitionArchivedItems,
} from './validate.js?v=13';

const WORKFLOW_PATH = '.github/workflows/build-apk.yml';
const DEFAULT_BUILD_REPO = 'ghbuilder-studio';
const SESSION_KEY = 'ghb.session';
const META_KEY = 'ghb.meta';
const APPS_KEY = 'ghb.apps';
const ARCHIVE_KEY = 'ghb.archive';
const THEME_KEY = 'ghb.theme';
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
  branchesCache: new Map(),
  tree: null,
  template: null,
  polls: new Map(),
  setupKey: null,
  apps: [],
  archive: [],
  releases: [],
  runs: [],
  activeProject: null,
  pendingArchiveTarget: null,
  projectFilter: 'all',
  repackagingFrom: null,
  ghFetching: 0,
  activeKeystore: null,
  loadedIconImg: null,
  loadedIconDataUrl: '',
  deferredInstallPrompt: null,
  lastPanelIdx: 0,
  lastWsTabIdx: 0,
  previewMode: 'splash',
  repoSha256Map: new Map(),
};

/* ============ থিম ও অফলাইন / PWA ============ */
function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#0a0f1d' : '#1d4ed8');
  try { localStorage.setItem(THEME_KEY, resolved); } catch { /* ignore */ }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
  applyTheme(saved === 'dark' ? 'dark' : 'light');
}

function currentEffectiveTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function toggleThemeAnimated(event) {
  const next = currentEffectiveTheme() === 'dark' ? 'light' : 'dark';
  const btn = $('#themeToggle');
  if (btn) {
    btn.classList.remove('is-switching');
    void btn.offsetWidth;
    btn.classList.add('is-switching');
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!document.startViewTransition || reducedMotion) {
    if (!reducedMotion) {
      document.documentElement.classList.add('theme-animating');
      clearTimeout(toggleThemeAnimated.fallbackTimer);
      toggleThemeAnimated.fallbackTimer = setTimeout(() => {
        document.documentElement.classList.remove('theme-animating');
      }, 380);
    }
    applyTheme(next);
    return;
  }

  const rect = btn?.getBoundingClientRect();
  const x = event?.clientX > 0 ? event.clientX : rect ? rect.left + rect.width / 2 : window.innerWidth - 48;
  const y = event?.clientY > 0 ? event.clientY : rect ? rect.top + rect.height / 2 : 28;
  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  const transition = document.startViewTransition(() => {
    applyTheme(next);
  });
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 540,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {});
}

function updateOfflineUI() {
  const banner = $('#offlineBanner');
  if (banner) banner.hidden = navigator.onLine !== false;
}

function updatePwaInstallUI() {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const btn = $('#pwaInstallBtn');
  const iosHint = $('#pwaIosHint');
  const badge = $('#pwaInstalledBadge');
  if (!btn || !iosHint || !badge) return;

  badge.hidden = !standalone;
  btn.hidden = standalone || !app.deferredInstallPrompt;
  iosHint.hidden = standalone || Boolean(app.deferredInstallPrompt) || !isIos;
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  app.deferredInstallPrompt = e;
  updatePwaInstallUI();
});

window.addEventListener('appinstalled', () => {
  app.deferredInstallPrompt = null;
  updatePwaInstallUI();
});

window.addEventListener('online', updateOfflineUI);
window.addEventListener('offline', updateOfflineUI);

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
  } catch { /* ignore */ }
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
    for (const k of keys.slice(0, 120)) trimmed[k] = meta[k];
    localStorage.setItem(META_KEY, JSON.stringify(trimmed));
  } catch { /* ignore */ }
}

function readLocalApps() {
  try { return JSON.parse(localStorage.getItem(APPS_KEY) || '{}'); } catch { return {}; }
}

function projectKey(profile) {
  return profile.id || makeProjectSlug(profile.packageName || profile.appName || 'project');
}

function saveLocalApp(profile) {
  try {
    const map = readLocalApps();
    const key = projectKey(profile);
    profile.id = key;
    map[key] = profile;
    localStorage.setItem(APPS_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

function removeLocalApp(key) {
  try {
    const map = readLocalApps();
    delete map[key];
    localStorage.setItem(APPS_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

function readLocalArchive() {
  try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}'); } catch { return {}; }
}

function writeLocalArchiveMap(items) {
  try {
    const map = {};
    for (const item of Array.isArray(items) ? items : Object.values(items || {})) {
      if (!item || typeof item !== 'object') continue;
      const key = projectKey(item);
      item.id = key;
      map[key] = item;
    }
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

function saveLocalArchiveItem(item) {
  try {
    const map = readLocalArchive();
    const key = projectKey(item);
    item.id = key;
    map[key] = item;
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

function removeLocalArchiveItem(key) {
  try {
    const map = readLocalArchive();
    delete map[key];
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

async function deleteRepoFileIfPresent(path, commitMessage) {
  if (!app.gh || !app.repo || navigator.onLine === false) return;
  try {
    const existing = await app.gh.getContent(app.repo, path);
    if (existing?.sha) {
      await app.gh.request(`/repos/${app.repo}/contents/${path}`, {
        method: 'DELETE',
        body: { message: commitMessage, sha: existing.sha },
      });
    }
  } catch { /* ignore */ }
}

function purgeExpiredArchiveItems(items) {
  const { active, expired } = partitionArchivedItems(items);
  if (expired.length > 0) {
    writeLocalArchiveMap(active);
    for (const exp of expired) {
      const k = projectKey(exp);
      deleteRepoFileIfPresent(`.ghbuilder/archive/${k}.json`, `auto-expire archive ${k}`);
    }
  }
  return active;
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
  const screenMap = {
    boot: $('#bootOverlay'),
    login: $('#loginScreen'),
    setup: $('#setupScreen'),
    app: $('#appScreen'),
  };
  for (const [key, el] of Object.entries(screenMap)) {
    if (!el) continue;
    const wasHidden = el.hidden;
    const active = key === name;
    el.hidden = !active;
    if (active && wasHidden && key !== 'boot') {
      triggerMotion(el, 'anim-enter');
    }
  }
  $('#userBox').hidden = name === 'login' || name === 'boot';
}

const VIEW_ANIM_CLASSES = ['anim-enter', 'anim-slide-forward', 'anim-slide-back', 'anim-tab-right', 'anim-tab-left', 'anim-pane'];
function triggerMotion(el, cls) {
  if (!el || !cls) return;
  el.classList.remove(...VIEW_ANIM_CLASSES);
  void el.offsetWidth;
  el.classList.add(cls);
}

function showPanel(name) {
  const order = { projects: 0, history: 1, settings: 2 };
  const nextIdx = order[name] ?? 0;
  const dirCls = nextIdx > app.lastPanelIdx ? 'anim-tab-right' : nextIdx < app.lastPanelIdx ? 'anim-tab-left' : 'anim-pane';
  app.lastPanelIdx = nextIdx;

  $$('.tab[data-panel]').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.panel === name)));
  const tabBar = $('.tabs');
  if (tabBar) tabBar.style.setProperty('--tab-idx', String(nextIdx));

  $$('.panel').forEach((p) => {
    const active = p.id === `panel-${name}`;
    p.hidden = !active;
    if (active) triggerMotion(p, dirCls);
  });
  if (name === 'projects') {
    if (!app.activeProject) showProjectsHome(false);
    refreshApps().catch((e) => notify(errorText(e), true));
  }
  if (name === 'history') refreshHistory().catch((e) => notify(errorText(e), true));
  if (name === 'settings') renderSettings();
}

function showProjectsHome(animate = true) {
  app.activeProject = null;
  app.repackagingFrom = null;
  const home = $('#projectsHomeView');
  const ws = $('#projectWorkspaceView');
  home.hidden = false;
  ws.hidden = true;
  if (animate) triggerMotion(home, 'anim-slide-back');
  renderFilteredProjects();
}

const WS_TAB_ORDER = { source: 0, design: 1, build: 2, kit: 3 };

function showWorkspaceSubtab(tabName) {
  const resolved = tabName === 'setup' ? 'source' : (tabName in WS_TAB_ORDER ? tabName : 'source');
  const nextIdx = WS_TAB_ORDER[resolved];
  const dirCls = nextIdx > app.lastWsTabIdx ? 'anim-tab-right' : nextIdx < app.lastWsTabIdx ? 'anim-tab-left' : 'anim-pane';
  app.lastWsTabIdx = nextIdx;

  $$('.ws-subtab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.ws === resolved)));
  const setupPane = $('#wsPaneSetup');
  const kitPane = $('#wsPaneKit');

  if (resolved === 'kit') {
    setupPane.hidden = true;
    kitPane.hidden = false;
    triggerMotion(kitPane, dirCls);
    ensureProjectSha256Loaded(app.activeProject).catch(() => undefined);
    refreshStoreKitTools();
    renderWorkspaceBuilds();
    return;
  }

  kitPane.hidden = true;
  setupPane.hidden = false;
  $$('.ws-step-pane').forEach((pane) => {
    const active = pane.dataset.wspane === resolved;
    pane.hidden = !active;
    if (active) triggerMotion(pane, dirCls);
  });
}

function openMobilePreview() {
  const backdrop = $('#previewBackdrop');
  if (!backdrop) return;
  if (window.innerWidth >= 960) {
    if ($('#wsPaneSetup')?.hidden) showWorkspaceSubtab('source');
    const aside = $('#previewAside');
    if (aside) {
      aside.scrollIntoView({ behavior: 'smooth', block: 'center' });
      aside.classList.remove('preview-highlight');
      void aside.offsetWidth;
      aside.classList.add('preview-highlight');
    }
    return;
  }
  updatePhonePreview();
  backdrop.classList.add('is-open');
}

function closeMobilePreview() {
  $('#previewBackdrop')?.classList.remove('is-open');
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
  showPanel('projects');
  loadRepoList().catch(() => undefined);
  refreshApps().catch(() => undefined);
  refreshHistory().catch(() => undefined);
}

/* ============ প্রজেক্ট ফর্ম ও প্রিভিউ ============ */
function currentSource() {
  return $('#buildForm').querySelector('input[name="source"]:checked')?.value ?? 'website';
}

function currentRepoConfigMode() {
  return $('#buildForm').querySelector('input[name="repoConfigMode"]:checked')?.value ?? 'custom';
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
  $('#repoConfigBox').hidden = !(src === 'zip' || src === 'github');
  if (src === 'website' || src === 'html') {
    const customRadio = $('#buildForm').querySelector('input[name="repoConfigMode"][value="custom"]');
    if (customRadio) customRadio.checked = true;
  }
  if (src === 'github') loadRepoList().catch((e) => notify(errorText(e), true));
  syncRepoConfigMode();
  updatePhonePreview();
}

function syncRepoConfigMode() {
  const src = currentSource();
  const inRepo = (src === 'zip' || src === 'github') && currentRepoConfigMode() === 'in_repo';
  $('#cfgInRepoHint').hidden = !inRepo;
  $('#customIdentityGroup').hidden = inRepo;
  $('#webviewProGroup').hidden = inRepo;
  $('#appName').required = !inRepo;
  $('#packageName').required = !inRepo;
  $('#versionName').required = !inRepo;
  $('#versionCode').required = !inRepo;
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

async function onRepoChange(full, targetBranch = '', targetFolder = '') {
  fillSelect($('#branchSelect'), [], 'loading');
  fillSelect($('#folderSelect'), [], 'pickBranchFirst');
  $('#autoDetectedRepoNote').hidden = true;
  if (!full) return;
  const branches = await withGithubSpinner(() => app.gh.listBranches(full));
  app.branchesCache.set(full, branches);
  fillSelect($('#branchSelect'), branches.map((b) => ({ value: b.name, label: b.name })), 'pickBranch');
  if (branches.length > 0) {
    const def =
      (targetBranch && branches.find((b) => b.name === targetBranch)) ||
      branches.find((b) => b.name === 'main' || b.name === 'master') ||
      branches[0];
    $('#branchSelect').value = def.name;
    await onBranchChange(full, def.name, targetFolder);
  }
}

async function onBranchChange(full, branch, targetFolder = '') {
  fillSelect($('#folderSelect'), [], 'loading');
  $('#autoDetectedRepoNote').hidden = true;
  if (!full || !branch) return;
  const tree = await withGithubSpinner(() => app.gh.getTree(full, branch));
  app.tree = { key: `${full}@${branch}`, data: tree };
  const dirs = tree.tree.filter((x) => x.type === 'tree').map((x) => x.path).slice(0, 500);
  const items = ['', ...dirs].map((d) => ({ value: d, label: d || t('rootFolder') }));
  fillSelect($('#folderSelect'), items, 'pickFolder');
  $('#folderSelect').value = targetFolder || '';

  const hasNativeCfg = tree.tree.some((x) => {
    if (x.type !== 'blob') return false;
    const base = x.path.split('/').pop();
    return base === 'build.gradle' || base === 'build.gradle.kts' || base === 'pubspec.yaml';
  });
  $('#autoDetectedRepoNote').hidden = !hasNativeCfg;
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

/* ============ অ্যাডাপ্টিভ আইকন, বটম ন্যাভ ও প্রিভিউ ============ */
async function loadIconBitmapFromFile(file) {
  if (!(file instanceof File) || file.size === 0) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(t('errIcon')));
      el.src = url;
    });
    const thumb = document.createElement('canvas');
    thumb.width = 128;
    thumb.height = 128;
    const tctx = thumb.getContext('2d');
    if (tctx) {
      const s = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const sx = Math.max(0, ((img.naturalWidth || img.width) - s) / 2);
      const sy = Math.max(0, ((img.naturalHeight || img.height) - s) / 2);
      tctx.drawImage(img, sx, sy, s, s, 0, 0, 128, 128);
      app.loadedIconDataUrl = thumb.toDataURL('image/png');
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderAdaptiveIconPngBytes(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  drawAdaptiveIconCanvas(c, app.loadedIconImg, {
    bgColor: $('#iconBgColor')?.value || '#2563eb',
    paddingPct: $('#iconPadding')?.value ?? 10,
    shape: $('#iconShape')?.value || 'squircle',
    appName: $('#appName')?.value || 'App',
  });
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(t('errIcon'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), canvas: c };
}

function refreshIconPreviews() {
  const opts = {
    bgColor: $('#iconBgColor')?.value || '#2563eb',
    paddingPct: $('#iconPadding')?.value ?? 10,
    shape: $('#iconShape')?.value || 'squircle',
    appName: $('#appName')?.value || 'App',
  };
  if ($('#iconPadVal')) $('#iconPadVal').textContent = `${opts.paddingPct}%`;
  const mini = $('#iconMiniCanvas');
  if (mini) drawAdaptiveIconCanvas(mini, app.loadedIconImg, opts);
  const splashIco = $('#previewIconCanvas');
  if (splashIco) drawAdaptiveIconCanvas(splashIco, app.loadedIconImg, opts);
  const appIco = $('#previewMiniIconCanvas');
  if (appIco) drawAdaptiveIconCanvas(appIco, app.loadedIconImg, opts);
}

function readBottomNavRows() {
  const rows = [];
  $$('#bottomNavRows .nav-row').forEach((row) => {
    const label = row.querySelector('.nav-lbl-inp')?.value?.trim() || '';
    const url = row.querySelector('.nav-url-inp')?.value?.trim() || '';
    if (label || url) rows.push({ label, url, icon: 'home' });
  });
  return normalizeBottomTabs(rows);
}

function addBottomNavRow(item = { label: '', url: '' }) {
  const wrap = $('#bottomNavRows');
  if (!wrap || wrap.childElementCount >= 5) return;
  const row = document.createElement('div');
  row.className = 'nav-row';

  const lbl = document.createElement('input');
  lbl.type = 'text';
  lbl.maxLength = 20;
  lbl.className = 'nav-lbl-inp';
  lbl.placeholder = t('navTabLabelPh');
  lbl.value = item.label || '';
  lbl.addEventListener('input', updatePhonePreview);

  const url = document.createElement('input');
  url.type = 'text';
  url.maxLength = 512;
  url.className = 'nav-url-inp';
  url.placeholder = t('navTabUrlPh');
  url.value = item.url || '';
  url.addEventListener('input', updatePhonePreview);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn btn-sm';
  del.textContent = '×';
  del.setAttribute('aria-label', 'Remove tab');
  del.addEventListener('click', () => {
    row.remove();
    updatePhonePreview();
  });

  row.append(lbl, url, del);
  wrap.appendChild(row);
  updatePhonePreview();
}

function setBottomNavRows(tabs = []) {
  const wrap = $('#bottomNavRows');
  if (!wrap) return;
  wrap.replaceChildren();
  for (const tab of normalizeBottomTabs(tabs)) {
    addBottomNavRow(tab);
  }
}

function isLightHex(hex) {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

function setPreviewMode(mode) {
  app.previewMode = mode === 'app' ? 'app' : 'splash';
  $$('.pmode-btn').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.pmode === app.previewMode));
  const splashView = $('#previewSplashView');
  const appView = $('#previewScreen');
  if (splashView) {
    splashView.hidden = app.previewMode !== 'splash';
    if (!splashView.hidden) triggerMotion(splashView, 'anim-pane');
  }
  if (appView) {
    appView.hidden = app.previewMode !== 'app';
    if (!appView.hidden) triggerMotion(appView, 'anim-pane');
  }
}

function updatePhonePreview() {
  refreshIconPreviews();
  const appName = $('#appName')?.value?.trim() || 'My App';
  const themeColor = normalizeHexColor($('#themeColor')?.value);
  const splashBg = normalizeHexColor($('#splashBgColor')?.value || themeColor, themeColor);
  const src = currentSource();
  const splashOn = $('#splashBox')?.checked !== false;

  if ($('#previewAppTitle')) $('#previewAppTitle').textContent = appName;
  if ($('#previewAppLabel')) $('#previewAppLabel').textContent = appName;
  if ($('#previewSplashLabel')) $('#previewSplashLabel').textContent = appName;
  if ($('#previewStatusbar')) {
    $('#previewStatusbar').style.backgroundColor = themeColor;
    $('#previewStatusbar').style.color = isLightHex(themeColor) ? '#0f172a' : '#ffffff';
  }

  const splashView = $('#previewSplashView');
  if (splashView) {
    const activeBg = splashOn ? splashBg : '#ffffff';
    splashView.style.backgroundColor = activeBg;
    splashView.style.color = isLightHex(activeBg) ? '#0f172a' : '#ffffff';
  }

  let targetText = '';
  if (src === 'website') targetText = $('#urlInput')?.value?.trim() || 'https://example.com';
  else if (src === 'html') targetText = 'file:///android_asset/www/index.html';
  else if (src === 'zip') targetText = $('#archiveInput')?.files?.[0]?.name || 'archive.zip';
  else targetText = activeGithubRepo() || 'owner/repository';
  if ($('#previewTargetLabel')) $('#previewTargetLabel').textContent = targetText;

  const htmlBox = $('#previewHtmlBox');
  if (htmlBox) {
    const htmlTxt = src === 'html' ? ($('#htmlInput')?.value?.trim() || '') : '';
    htmlBox.hidden = !htmlTxt;
    if (htmlTxt) $('#previewHtmlSnippet').textContent = htmlTxt.slice(0, 180);
  }

  const tabs = readBottomNavRows();
  const bnav = $('#previewBottomNav');
  if (bnav) {
    bnav.replaceChildren();
    bnav.hidden = tabs.length < 2;
    for (const tab of tabs) {
      const s = document.createElement('span');
      s.textContent = tab.label;
      bnav.appendChild(s);
    }
  }
}

/* ============ কাস্টম ফর্ম helper ও প্রজেক্ট সংরক্ষণ ============ */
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
  app.repackagingFrom = null;
  $('#updateBanner').hidden = true;
  $('#signLockedNote').hidden = true;
  $('#signingModeGroup').hidden = false;
  $('#packageName').readOnly = false;
}

function openProjectWorkspace(profile, subtab = 'source') {
  app.activeProject = profile;
  app.repackagingFrom = null;
  app.loadedIconImg = null;
  app.loadedIconDataUrl = profile.iconDataUrl || '';
  app.lastWsTabIdx = 0;
  closeMobilePreview();

  $('#projectsHomeView').hidden = true;
  const ws = $('#projectWorkspaceView');
  ws.hidden = false;
  triggerMotion(ws, 'anim-slide-forward');
  if (typeof window !== 'undefined' && window.scrollY > 90) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('#wsProjectTitle').textContent = profile.appName || profile.packageName || 'Project';
  $('#wsProjectMeta').textContent = [profile.packageName || 'repo-config', `v${profile.versionName || '1.0.0'} (${profile.versionCode || 1})`].join(' · ');

  const srcRadio = $('#buildForm').querySelector(`input[name="source"][value="${profile.source || 'website'}"]`);
  if (srcRadio) srcRadio.checked = true;
  const cfgRadio = $('#buildForm').querySelector(`input[name="repoConfigMode"][value="${profile.repoConfigMode || 'custom'}"]`);
  if (cfgRadio) cfgRadio.checked = true;
  syncSource();

  $('#urlInput').value = profile.url || '';
  $('#htmlInput').value = profile.html || '';
  $('#repoUrlInput').value = profile.repo ? `https://github.com/${profile.repo}` : '';
  if (profile.source === 'github' && profile.repo) {
    onRepoChange(profile.repo, profile.branch || '', profile.folder || '').catch(() => undefined);
  }

  $('#appName').value = profile.appName || '';
  $('#packageName').value = profile.packageName || '';
  $('#packageName').dataset.touched = profile.packageName ? '1' : '';
  $('#packageName').readOnly = false;
  $('#versionName').value = profile.versionName || '1.0.0';
  $('#versionCode').value = String(profile.versionCode || 1);
  if (profile.minSdk) $('#minSdk').value = String(profile.minSdk);

  $('#iconBgColor').value = normalizeHexColor(profile.iconBgColor, '#2563eb');
  $('#iconPadding').value = String(profile.iconPadding ?? 10);
  $('#iconShape').value = profile.iconShape || 'squircle';
  if (profile.iconDataUrl) {
    const img = new Image();
    img.onload = () => { app.loadedIconImg = img; refreshIconPreviews(); };
    img.src = profile.iconDataUrl;
  }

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
  $('#splashBox').checked = profile.splashEnabled !== false;
  $('#splashBgColor').value = normalizeHexColor(profile.splashBgColor || profile.themeColor);
  $('#pullRefreshBox').checked = profile.pullToRefresh !== false;
  $('#fullscreenBox').checked = Boolean(profile.fullscreen);
  $('#pinchZoomBox').checked = profile.pinchZoom !== false;
  $('#exitConfirmBox').checked = profile.exitConfirm !== false;
  if ($('#cleanUaBox')) $('#cleanUaBox').checked = Boolean(profile.cleanUserAgent);
  if ($('#r8ShrinkBox')) $('#r8ShrinkBox').checked = Boolean(profile.r8Shrink);
  $('#orientationSelect').value = normalizeOrientation(profile.orientation);
  $('#externalLinksSelect').value = profile.externalLinks === 'external_browser' ? 'external_browser' : 'in_app';
  $('#offlineMsgInput').value = profile.offlineMessage || '';

  setBottomNavRows(profile.bottomNav || []);

  $('#bridgeBox').checked = profile.bridgeEnabled !== false;
  $('#appLockBox').checked = profile.appLock === 'biometric';
  $('#deepSchemeInput').value = profile.deepLinkScheme || '';
  $('#deepHostInput').value = profile.deepLinkHost || '';
  $('#updateFeedInput').value = profile.updateFeedUrl || '';
  $('#customCssInput').value = profile.customCss || '';
  $('#customJsInput').value = profile.customJs || '';

  $('#admobAppInput').value = profile.admobAppId || '';
  $('#admobBannerInput').value = profile.admobBannerId || '';
  $('#admobInterInput').value = profile.admobInterstitialId || '';

  $('#featureTaglineInput').value = profile.tagline || '';
  $('#privacyEmailInput').value = profile.privacyEmail || '';
  if ($('#devSha256Input')) {
    const cachedFp = profile.packageName ? (app.repoSha256Map.get(safePkgSlug(profile.packageName)) || '') : '';
    $('#devSha256Input').value = cachedFp;
  }

  if (profile.hasSavedKey && profile.packageName) {
    $('#signLockedNote').textContent = t('signLockedNote', { pkg: profile.packageName });
    $('#signLockedNote').hidden = false;
  } else {
    $('#signLockedNote').hidden = true;
  }
  $('#updateBanner').hidden = true;
  $('#buildError').textContent = '';

  showWorkspaceSubtab(subtab);
  setPreviewMode(profile.splashEnabled === false ? 'app' : 'splash');
  updatePhonePreview();
  checkRepoCommitSync(profile).catch(() => undefined);
}

async function checkRepoCommitSync(profile) {
  const banner = $('#repoSyncBanner');
  if (!banner) return;
  banner.hidden = true;
  if (!app.gh || profile.source !== 'github' || !profile.repo || !profile.lastSyncedCommitSha) return;
  try {
    const branches = await app.gh.listBranches(profile.repo);
    const b = branches.find((x) => x.name === (profile.branch || 'main')) || branches[0];
    const latestSha = b?.commit?.sha;
    if (latestSha && latestSha !== profile.lastSyncedCommitSha) {
      $('#repoSyncText').textContent = t('repoSyncNotice', { repo: profile.repo, sha: latestSha.slice(0, 7) });
      banner.hidden = false;
    }
  } catch { /* ignore */ }
}

function enterRepackageMode(profile) {
  openProjectWorkspace(profile, 'source');
  app.repackagingFrom = profile.packageName || null;
  const cfgRadio = $('#buildForm').querySelector('input[name="repoConfigMode"][value="custom"]');
  if (cfgRadio) cfgRadio.checked = true;
  syncRepoConfigMode();

  const sameCode = Number(profile.versionCode) || 1;
  $('#updateBannerText').textContent = t('repackNotice', { name: profile.appName || profile.packageName, code: sameCode });
  $('#updateBanner').hidden = false;
  $('#packageName').readOnly = false;
  $('#versionCode').value = String(sameCode);
  $('#signLockedNote').hidden = true;

  $('#packageName').scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => {
    $('#packageName').focus();
    $('#packageName').select();
  }, 180);
}

function snapshotFormAsDraft(existing = app.activeProject) {
  const form = $('#buildForm');
  const fd = new FormData(form);
  const src = currentSource();
  const repoConfigMode = (src === 'zip' || src === 'github') ? currentRepoConfigMode() : 'custom';
  const appName = String(fd.get('appName') || existing?.appName || 'My App').trim().slice(0, 40);
  let packageName = String(fd.get('packageName') || existing?.packageName || '').trim();
  if (!packageName && appName) packageName = suggestPackageName(appName);

  const rawIconBg = normalizeHexColor(fd.get('iconBgColor'));
  return {
    ...(existing || {}),
    id: existing?.id || makeProjectSlug(packageName || appName || crypto.randomUUID()),
    appName,
    packageName,
    versionName: String(fd.get('versionName') || '1.0.0').trim().replace(/^v(?=\d)/i, '') || '1.0.0',
    versionCode: normalizeVersionCode(fd.get('versionCode')) || 1,
    minSdk: Number(fd.get('minSdk')) || 24,
    source: src,
    repoConfigMode,
    url: src === 'website' ? normalizeWebsiteUrl(String(fd.get('url') || '')) : (existing?.url || ''),
    html: src === 'html' ? String(fd.get('html') || '').slice(0, 100000) : (existing?.html || ''),
    repo: activeGithubRepo() || existing?.repo || '',
    branch: String(fd.get('branch') || existing?.branch || ''),
    folder: String(fd.get('folder') || existing?.folder || ''),
    outputFormat: currentOutputFormat(),
    permissions: {
      internet: form.querySelector('input[name="permInternet"]').checked,
      camera: form.querySelector('input[name="permCamera"]').checked,
      microphone: form.querySelector('input[name="permMic"]').checked,
      location: form.querySelector('input[name="permLocation"]').checked,
      storage: form.querySelector('input[name="permStorage"]').checked,
      notifications: form.querySelector('input[name="permNotifications"]').checked,
    },
    themeColor: normalizeHexColor(fd.get('themeColor')),
    splashEnabled: Boolean(form.querySelector('input[name="splashEnabled"]').checked),
    splashBgColor: normalizeHexColor(fd.get('splashBgColor')),
    pullToRefresh: Boolean(form.querySelector('input[name="pullToRefresh"]').checked),
    fullscreen: Boolean(form.querySelector('input[name="fullscreen"]').checked),
    pinchZoom: Boolean(form.querySelector('input[name="pinchZoom"]').checked),
    exitConfirm: Boolean(form.querySelector('input[name="exitConfirm"]').checked),
    cleanUserAgent: Boolean(form.querySelector('input[name="cleanUserAgent"]')?.checked),
    r8Shrink: Boolean(form.querySelector('input[name="r8Shrink"]')?.checked),
    orientation: normalizeOrientation(fd.get('orientation')),
    externalLinks: fd.get('externalLinks') === 'external_browser' ? 'external_browser' : 'in_app',
    offlineMessage: String(fd.get('offlineMessage') || '').trim().slice(0, 200),
    bottomNav: readBottomNavRows(),
    bridgeEnabled: Boolean(form.querySelector('input[name="bridgeEnabled"]').checked),
    appLock: form.querySelector('input[name="appLock"]').checked ? 'biometric' : 'none',
    deepLinkScheme: normalizeDeepLinkScheme(fd.get('deepLinkScheme')),
    deepLinkHost: normalizeDeepLinkHost(fd.get('deepLinkHost')),
    updateFeedUrl: String(fd.get('updateFeedUrl') || '').trim().slice(0, 512),
    customCss: String(fd.get('customCss') || '').slice(0, 16000),
    customJs: String(fd.get('customJs') || '').slice(0, 16000),
    admobAppId: String(fd.get('admobAppId') || '').trim(),
    admobBannerId: String(fd.get('admobBannerId') || '').trim(),
    admobInterstitialId: String(fd.get('admobInterstitialId') || '').trim(),
    iconBgColor: rawIconBg,
    iconPadding: Number(fd.get('iconPadding') ?? 10),
    iconShape: String(fd.get('iconShape') || 'squircle'),
    iconDataUrl: app.loadedIconDataUrl || existing?.iconDataUrl || '',
    tagline: $('#featureTaglineInput')?.value?.trim() || existing?.tagline || '',
    privacyEmail: $('#privacyEmailInput')?.value?.trim() || existing?.privacyEmail || '',
    updatedAt: new Date().toISOString(),
  };
}

async function persistDraftToRepo(profile) {
  saveLocalApp(profile);
  const idx = app.apps.findIndex((a) => projectKey(a) === profile.id);
  if (idx >= 0) app.apps[idx] = profile;
  else app.apps.unshift(profile);

  if (app.gh && app.repo && navigator.onLine !== false) {
    const path = `.ghbuilder/apps/${profile.id}.json`;
    try {
      const existing = await app.gh.getContent(app.repo, path);
      await app.gh.putContent(
        app.repo,
        path,
        ENC.encode(JSON.stringify(profile, null, 2)),
        `draft: ${profile.appName || profile.id}`,
        existing?.sha,
      );
    } catch { /* offline / deferred safely */ }
  }
}

class FieldValidationError extends Error {
  constructor(message, fieldSelector) {
    super(message);
    this.fieldSelector = fieldSelector;
  }
}

async function collectValues(form) {
  const fd = new FormData(form);
  const source = currentSource();
  const repoConfigMode = (source === 'zip' || source === 'github') ? currentRepoConfigMode() : 'custom';
  const useRepoConfig = repoConfigMode === 'in_repo';

  let appName = String(fd.get('appName') || '').trim();
  let packageName = String(fd.get('packageName') || '').trim();
  if (useRepoConfig && !appName) appName = app.activeProject?.appName || 'App';
  if (!packageName && appName) packageName = suggestPackageName(appName);

  const versionName = useRepoConfig
    ? (String(fd.get('versionName') || '1.0.0').trim() || '1.0.0')
    : String(fd.get('versionName') || '').trim().replace(/^v(?=\d)/i, '');
  const versionCode = useRepoConfig
    ? (normalizeVersionCode(fd.get('versionCode')) || 1)
    : normalizeVersionCode(fd.get('versionCode'));
  const signingMode = currentSigningMode();
  const outputFormat = currentOutputFormat();

  const fbFile = fd.get('firebaseJsonFile');
  let firebaseBytes = null;
  if (fbFile instanceof File && fbFile.size > 0) {
    firebaseBytes = new Uint8Array(await fbFile.arrayBuffer());
  }

  const draft = snapshotFormAsDraft(app.activeProject);
  const v = {
    ...draft,
    appName,
    packageName,
    versionName,
    versionCode,
    useRepoConfig,
    signingMode,
    outputFormat,
    keystoreBytes: null,
    keystorePass: String(fd.get('keystorePass') || ''),
    keyAlias: String(fd.get('keyAlias') || '').trim(),
    keyPass: String(fd.get('keyPass') || ''),
    firebaseGoogleServicesJson: firebaseBytes,
  };

  if (!useRepoConfig) {
    if (!v.appName || v.appName.length > 40) throw new FieldValidationError(t('errAppName'), '#appName');
    if (!isValidPackageName(v.packageName)) throw new FieldValidationError(t('errPackage'), '#packageName');
    if (!VERSION_RE.test(v.versionName)) throw new FieldValidationError(t('errVersion'), '#versionName');
    if (!v.versionCode) throw new FieldValidationError(t('errVersionCode'), '#versionCode');
    if (!ALLOWED_MIN_SDK.includes(v.minSdk)) throw new FieldValidationError(t('errMinSdk'), '#minSdk');
  }

  if (v.source === 'website' && !isValidWebsiteUrl(v.url)) throw new FieldValidationError(t('errUrl'), '#urlInput');
  if (v.source === 'html' && !v.html.trim()) throw new FieldValidationError(t('errHtmlEmpty'), '#htmlInput');
  if (v.source === 'zip') {
    const file = fd.get('archive');
    if (!(file instanceof File) || file.size === 0) throw new FieldValidationError(t('errZipMissing'), '#archiveInput');
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!isZip(head)) throw new FieldValidationError(t('errZipInvalid'), '#archiveInput');
    v.archiveFile = file;
  }
  if (v.source === 'github') {
    if (!REPO_RE.test(v.repo)) throw new FieldValidationError(t('errRepoSelect'), '#repoUrlInput');
    if (!isSafeBranch(v.branch)) throw new FieldValidationError(t('errBranchSelect'), '#branchSelect');
    if (v.folder && !normalizeRepoPath(v.folder)) throw new FieldValidationError(t('errFolder'), '#folderSelect');
  }

  if (v.signingMode === 'custom') {
    const ksFile = fd.get('keystoreFile');
    if (!(ksFile instanceof File) || ksFile.size === 0) throw new FieldValidationError(t('errKeystoreMissing'), '#keystoreFile');
    if (!v.keystorePass || !v.keyAlias || !v.keyPass) throw new FieldValidationError(t('errKeystoreFields'), '#keystorePass');
    v.keystoreBytes = new Uint8Array(await ksFile.arrayBuffer());
  }

  if (!useRepoConfig && (app.loadedIconImg || (fd.get('icon') instanceof File && fd.get('icon').size > 0))) {
    if (fd.get('icon') instanceof File && fd.get('icon').size > 0) {
      app.loadedIconImg = await loadIconBitmapFromFile(fd.get('icon'));
    }
    const { bytes } = await renderAdaptiveIconPngBytes(512);
    v.icon = bytes;
    v.iconDataUrl = app.loadedIconDataUrl || v.iconDataUrl || '';
  } else {
    v.icon = null;
  }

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
  let commitShaUsed = v.lastSyncedCommitSha || '';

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
    const branches = app.branchesCache.get(v.repo) || (await app.gh.listBranches(v.repo));
    const bObj = branches.find((b) => b.name === v.branch);
    if (bObj?.commit?.sha) commitShaUsed = bObj.commit.sha;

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
    if (v.firebaseGoogleServicesJson) {
      add.set(`${dir}/.ghbuilder-firebase/google-services.json`, v.firebaseGoogleServicesJson);
    }
  } else if (v.source === 'zip' && v.useRepoConfig) {
    // ZIP will be unpacked cleanly in GitHub Actions; keep metadata only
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
        splashEnabled: v.splashEnabled,
        splashBgColor: v.splashBgColor,
        fullscreen: v.fullscreen,
        pullToRefresh: v.pullToRefresh,
        pinchZoom: v.pinchZoom,
        exitConfirm: v.exitConfirm,
        orientation: v.orientation,
        externalLinks: v.externalLinks,
        offlineMessage: v.offlineMessage,
        bottomNav: v.bottomNav,
        bridgeEnabled: v.bridgeEnabled,
        appLock: v.appLock,
        deepLinkScheme: v.deepLinkScheme,
        deepLinkHost: v.deepLinkHost,
        updateFeedUrl: v.updateFeedUrl,
        customCss: v.customCss,
        customJs: v.customJs,
        cleanUserAgent: Boolean(v.cleanUserAgent),
        r8Shrink: Boolean(v.r8Shrink),
        admobAppId: ADMOB_APP_RE.test(v.admobAppId) ? v.admobAppId : '',
        admobBannerId: ADMOB_UNIT_RE.test(v.admobBannerId) ? v.admobBannerId : '',
        admobInterstitialId: ADMOB_UNIT_RE.test(v.admobInterstitialId) ? v.admobInterstitialId : '',
        firebaseGoogleServicesJson: v.firebaseGoogleServicesJson,
      },
      smallWebFiles,
    );
    for (const [path, content] of project) addBlobOrChunks(add, `${dir}/${path}`, content);
    for (const [path, content] of largeWebFiles) addBlobOrChunks(add, `${dir}/app/src/main/assets/www/${path}`, content);
  }

  const profileSlug = v.id || makeProjectSlug(v.packageName || v.appName);
  const appProfile = {
    ...v,
    id: profileSlug,
    archiveFile: undefined,
    keystoreBytes: undefined,
    keystorePass: undefined,
    keyPass: undefined,
    firebaseGoogleServicesJson: undefined,
    icon: undefined,
    isDraft: false,
    hasSavedKey: true,
    lastSyncedCommitSha: commitShaUsed,
    lastBuildId: id,
    runLabel,
    updatedAt: new Date().toISOString(),
  };

  add.set(`${dir}/.ghbuilder-meta.json`, ENC.encode(JSON.stringify({
    packageName: v.packageName,
    profileSlug,
    outputFormat: v.outputFormat,
    useRepoConfig: Boolean(v.useRepoConfig),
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
  app.activeProject = appProfile;
  rememberBuild(id, {
    appName: v.appName,
    packageName: v.packageName,
    projectId: profileSlug,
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
        await refreshHistory();
        await refreshApps();
        if (app.activeProject) renderWorkspaceBuilds();
        return;
      }
      if (!$('#panel-history').hidden || !$('#wsPaneKit').hidden) {
        await refreshHistory();
        if (app.activeProject) renderWorkspaceBuilds();
      }
    } catch { /* retry next tick */ }
    if (tries >= 260) {
      app.polls.delete(id);
      return;
    }
    const delay = tries <= 10 ? 3000 : 8000;
    app.polls.set(id, setTimeout(poll, delay));
  };
  app.polls.set(id, setTimeout(poll, 3000));
}

/* ============ প্রজেক্ট তালিকা ও ১৫-দিনের আর্কাইভ ============ */
function updateArchiveChipLabel() {
  const chip = $('#archiveFilterChip');
  if (!chip) return;
  const count = app.archive.length;
  chip.textContent = count > 0 ? t('filterArchiveCount', { n: count }) : t('filterArchive');
}

async function refreshApps() {
  if (!app.gh || !app.repo) return;
  const sk = $('#appsSkeleton');
  const showSk = $('#appsList').childElementCount === 0;
  if (showSk && sk) {
    sk.hidden = false;
    $('#appsEmpty').hidden = true;
  }
  try {
    const [dirEntries, archiveEntries, releases] = await Promise.all([
      app.gh.listDir(app.repo, '.ghbuilder/apps'),
      app.gh.listDir(app.repo, '.ghbuilder/archive'),
      app.gh.listReleases(app.repo),
    ]);
    app.releases = releases;

    const byKey = { ...readLocalApps() };
    const jsonEntries = dirEntries.filter((x) => x.type === 'file' && x.name.endsWith('.json'));

    const archiveByKey = { ...readLocalArchive() };
    const archiveJsonEntries = archiveEntries.filter((x) => x.type === 'file' && x.name.endsWith('.json'));

    await Promise.all([
      ...jsonEntries.map(async (entry) => {
        try {
          const file = await app.gh.getContent(app.repo, entry.path);
          if (file?.content) {
            const parsed = JSON.parse(DEC.decode(base64ToBytes(file.content)));
            if (parsed?.packageName || parsed?.id) {
              const k = projectKey(parsed);
              parsed.id = k;
              const prev = byKey[k];
              if (!prev || String(parsed.updatedAt || '') >= String(prev.updatedAt || '')) {
                byKey[k] = parsed;
              }
            }
          }
        } catch { /* ignore */ }
      }),
      ...archiveJsonEntries.map(async (entry) => {
        try {
          const file = await app.gh.getContent(app.repo, entry.path);
          if (file?.content) {
            const parsed = JSON.parse(DEC.decode(base64ToBytes(file.content)));
            if (parsed?.packageName || parsed?.id) {
              const k = projectKey(parsed);
              parsed.id = k;
              const prev = archiveByKey[k];
              if (!prev || String(parsed.archivedAt || '') >= String(prev.archivedAt || '')) {
                archiveByKey[k] = parsed;
              }
            }
          }
        } catch { /* ignore */ }
      }),
    ]);

    const activeArchive = purgeExpiredArchiveItems(Object.values(archiveByKey));
    writeLocalArchiveMap(activeArchive);
    app.archive = activeArchive.sort((a, b) => String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')));

    app.apps = Object.values(byKey).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    updateArchiveChipLabel();
    renderFilteredProjects();
  } finally {
    if (sk) sk.hidden = true;
  }
}

function renderFilteredProjects() {
  const q = ($('#projectSearch')?.value || '').trim().toLowerCase();
  const filter = app.projectFilter || 'all';
  const isArchiveView = filter === 'archive';

  if (isArchiveView) {
    const cleaned = purgeExpiredArchiveItems(app.archive);
    if (cleaned.length !== app.archive.length) {
      app.archive = cleaned;
    }
  }
  updateArchiveChipLabel();

  const banner = $('#archiveNoticeBanner');
  if (banner) banner.hidden = !isArchiveView;

  const sourceList = isArchiveView ? app.archive : app.apps;
  const filtered = sourceList.filter((item) => {
    if (!isArchiveView && filter !== 'all' && (item.source || 'website') !== filter) return false;
    if (!q) return true;
    return (
      String(item.appName || '').toLowerCase().includes(q) ||
      String(item.packageName || '').toLowerCase().includes(q)
    );
  });
  renderApps(filtered, isArchiveView);
}

const SOURCE_KEYS = { website: 'srcLabelWebsite', html: 'srcLabelHtml', zip: 'srcLabelZip', github: 'srcLabelGithub' };

function renderApps(apps, isArchiveView = false) {
  const list = $('#appsList');
  list.replaceChildren();
  const emptyCard = $('#appsEmpty');
  emptyCard.hidden = apps.length > 0;
  if (emptyCard && apps.length === 0) {
    const emptyTitle = $('#appsEmptyTitle');
    const emptyDesc = $('#appsEmptyDesc');
    const emptyBtn = $('#appsEmptyNewBtn');
    if (emptyTitle) emptyTitle.textContent = t(isArchiveView ? 'emptyArchiveTitle' : 'emptyProjectsTitle');
    if (emptyDesc) emptyDesc.textContent = t(isArchiveView ? 'emptyArchiveDesc' : 'emptyProjects');
    if (emptyBtn) emptyBtn.hidden = isArchiveView;
  }

  for (const item of apps) {
    const li = document.createElement('li');
    li.className = 'build-item';

    const top = document.createElement('div');
    top.className = 'build-top';

    const head = document.createElement('div');
    head.className = 'project-card-head';

    const avatar = document.createElement('div');
    avatar.className = 'project-avatar';
    avatar.style.backgroundColor = normalizeHexColor(item.iconBgColor || item.themeColor);
    if (item.iconDataUrl) {
      const img = document.createElement('img');
      img.src = item.iconDataUrl;
      img.alt = '';
      avatar.appendChild(img);
    } else {
      avatar.textContent = (item.appName || 'A').slice(0, 2).toUpperCase();
    }

    const titleWrap = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'build-name';
    name.textContent = item.appName || item.packageName || 'Untitled';
    const pkg = document.createElement('div');
    pkg.className = 'build-meta';
    pkg.textContent = item.packageName || t(SOURCE_KEYS[item.source] || 'srcLabelWebsite');
    titleWrap.append(name, pkg);
    head.append(avatar, titleWrap);

    if (isArchiveView) {
      const status = getArchiveStatus(item.archivedAt);
      const countdown = document.createElement('span');
      countdown.className = 'archive-countdown tabular-num';
      countdown.textContent = status.daysLeft <= 1
        ? t('archiveExpiresToday')
        : t('archiveDaysLeft', { days: status.daysLeft });
      top.append(head, countdown);
    } else {
      const badge = document.createElement('span');
      badge.className = item.isDraft ? 'status-tag warn' : 'status-tag ok';
      badge.textContent = item.isDraft ? t('draftBadge') : t('signedKeyBadge');
      top.append(head, badge);
    }

    const meta = document.createElement('div');
    meta.className = 'build-meta tabular-num';
    const srcLabel = t(SOURCE_KEYS[item.source] || 'srcLabelWebsite');
    meta.textContent = `${srcLabel} · ${t('versionMeta', { vname: item.versionName || '1.0.0', vcode: item.versionCode || 1 })}`;

    const actions = document.createElement('div');
    actions.className = 'build-actions';

    if (isArchiveView) {
      // আর্কাইভ থেকে ম্যানুয়ালি ডিলিট করা যাবে না — শুধু রিস্টোর করা যাবে।
      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'btn btn-primary';
      restoreBtn.textContent = t('restoreProjectBtn');
      restoreBtn.addEventListener('click', () => restoreProject(item, restoreBtn));
      actions.appendChild(restoreBtn);
    } else {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary';
      openBtn.textContent = t('openWorkspaceBtn');
      openBtn.addEventListener('click', () => openProjectWorkspace(item, 'source'));
      actions.appendChild(openBtn);

      const cloneBtn = document.createElement('button');
      cloneBtn.type = 'button';
      cloneBtn.className = 'btn';
      cloneBtn.textContent = t('cloneProjectBtn');
      cloneBtn.addEventListener('click', () => duplicateProject(item));
      actions.appendChild(cloneBtn);

      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'btn key-btn';
      keyBtn.title = t('ksModalTitle');
      keyBtn.textContent = t('keystoreBtn');
      keyBtn.addEventListener('click', () => openKeystoreModal(item));
      actions.appendChild(keyBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm btn-danger-ghost';
      delBtn.textContent = t('deleteProjectBtn');
      delBtn.addEventListener('click', () => openArchiveConfirmModal(item));
      actions.appendChild(delBtn);
    }

    li.append(top, meta, actions);
    list.appendChild(li);
  }
}

async function duplicateProject(item) {
  const copyPkg = `${item.packageName || 'com.example.app'}_copy`.slice(0, 100);
  const copy = {
    ...item,
    id: makeProjectSlug(`${item.id || item.appName}-copy-${Date.now().toString(36).slice(-4)}`),
    appName: `${item.appName || 'App'} Copy`.slice(0, 40),
    packageName: isValidPackageName(copyPkg) ? copyPkg : suggestPackageName(`${item.appName || 'App'} Copy`),
    isDraft: true,
    hasSavedKey: false,
    lastBuildId: null,
    updatedAt: new Date().toISOString(),
  };
  await persistDraftToRepo(copy);
  notify(t('projectCloned'));
  openProjectWorkspace(copy, 'source');
}

function openArchiveConfirmModal(item) {
  app.pendingArchiveTarget = item;
  const label = item.appName || item.packageName || 'Project';
  if ($('#confirmArchiveProjectMeta')) {
    $('#confirmArchiveProjectMeta').textContent = item.packageName ? `${label} · ${item.packageName}` : label;
  }
  if ($('#confirmArchiveDesc')) {
    $('#confirmArchiveDesc').textContent = t('confirmArchiveDesc', { name: label });
  }
  const overlay = $('#confirmArchiveOverlay');
  if (overlay) {
    overlay.hidden = false;
    setTimeout(() => $('#confirmArchiveCancelBtn')?.focus(), 80);
  }
}

function closeArchiveConfirmModal() {
  app.pendingArchiveTarget = null;
  const overlay = $('#confirmArchiveOverlay');
  if (overlay) overlay.hidden = true;
}

async function archiveProject(item) {
  if (!item) return;
  const key = projectKey(item);
  const nowIso = new Date().toISOString();
  const status = getArchiveStatus(nowIso);
  const archivedItem = {
    ...item,
    id: key,
    archivedAt: nowIso,
    expiresAt: status.expiresAt,
  };

  removeLocalApp(key);
  app.apps = app.apps.filter((a) => projectKey(a) !== key);

  saveLocalArchiveItem(archivedItem);
  app.archive = [archivedItem, ...app.archive.filter((a) => projectKey(a) !== key)];
  closeArchiveConfirmModal();
  updateArchiveChipLabel();
  renderFilteredProjects();
  notify(t('archiveMovedNotice', { name: item.appName || item.packageName || 'Project' }));

  if (app.gh && app.repo && navigator.onLine !== false) {
    const archivePath = `.ghbuilder/archive/${key}.json`;
    try {
      const existingArch = await app.gh.getContent(app.repo, archivePath);
      await app.gh.putContent(
        app.repo,
        archivePath,
        ENC.encode(JSON.stringify(archivedItem, null, 2)),
        `archive ${key} (retain ${ARCHIVE_RETENTION_DAYS}d)`,
        existingArch?.sha,
      );
    } catch { /* ignore */ }
    await deleteRepoFileIfPresent(`.ghbuilder/apps/${key}.json`, `move ${key} to archive`);
  }
}

async function restoreProject(item, btn = null) {
  if (!item) return;
  const key = projectKey(item);
  setBusy(btn, true);
  try {
    const restored = { ...item };
    delete restored.archivedAt;
    delete restored.expiresAt;
    restored.id = key;
    restored.updatedAt = new Date().toISOString();

    removeLocalArchiveItem(key);
    app.archive = app.archive.filter((a) => projectKey(a) !== key);
    await persistDraftToRepo(restored);
    await deleteRepoFileIfPresent(`.ghbuilder/archive/${key}.json`, `restore ${key} from archive`);

    app.projectFilter = 'all';
    $$('#projectFilter .fchip').forEach((c) => c.classList.toggle('is-active', c.dataset.filter === 'all'));
    updateArchiveChipLabel();
    renderFilteredProjects();
    notify(t('projectRestoredNotice', { name: restored.appName || restored.packageName || 'Project' }));
  } finally {
    setBusy(btn, false);
  }
}

/* ============ স্টোর কিট ও QR মডাল ============ */
function openQrModal(url) {
  const mount = $('#qrSvgMount');
  mount.replaceChildren();
  mount.appendChild(renderQrSvgElement(url, 220));
  $('#qrUrlPreview').textContent = url;
  $('#qrOverlay').hidden = false;
}

function closeQrModal() {
  $('#qrOverlay').hidden = true;
}

async function ensureProjectSha256Loaded(proj) {
  if (!proj?.packageName || !app.gh || !app.repo || navigator.onLine === false) return;
  const safePkg = safePkgSlug(proj.packageName);
  if (app.repoSha256Map.has(safePkg)) {
    const fp = app.repoSha256Map.get(safePkg);
    if (fp && $('#devSha256Input') && !$('#devSha256Input').value.trim()) {
      $('#devSha256Input').value = fp;
      refreshStoreKitTools();
    }
    return;
  }
  try {
    const credsBytes = await readRepoBytes(`.ghbuilder/keys/${safePkg}.json`);
    if (!credsBytes) return;
    const creds = JSON.parse(DEC.decode(credsBytes));
    const fp = String(creds?.sha256 || '').trim().toUpperCase();
    app.repoSha256Map.set(safePkg, fp);
    if (fp && $('#devSha256Input') && !$('#devSha256Input').value.trim() && app.activeProject?.packageName === proj.packageName) {
      $('#devSha256Input').value = fp;
      refreshStoreKitTools();
    }
  } catch { /* no saved key yet */ }
}

async function refreshStoreKitTools() {
  const proj = snapshotFormAsDraft(app.activeProject);
  const fc = $('#featureCanvas');
  if (fc) {
    const iconRes = await renderAdaptiveIconPngBytes(256).catch(() => null);
    drawFeatureGraphicCanvas(fc, {
      appName: proj.appName || 'My App',
      tagline: $('#featureTaglineInput')?.value?.trim() || 'Fast Android App built on GHbuilder',
      themeColor: proj.themeColor,
      iconCanvas: iconRes?.canvas || null,
    });
  }
  const policy = generatePrivacyPolicy({
    appName: proj.appName,
    packageName: proj.packageName,
    contactEmail: $('#privacyEmailInput')?.value?.trim() || 'support@example.com',
    permissions: proj.permissions,
    admobAppId: proj.admobAppId,
    hasFirebase: Boolean(app.activeProject?.hasFirebase),
  });
  if ($('#privacyOutput')) $('#privacyOutput').value = policy.md;

  const sha256 = $('#devSha256Input')?.value?.trim() || (proj.packageName ? app.repoSha256Map.get(safePkgSlug(proj.packageName)) : '') || '';
  if ($('#assetLinksOutput')) {
    $('#assetLinksOutput').value = generateAssetLinksJson({
      packageName: proj.packageName || 'com.example.app',
      sha256,
    });
  }
  if ($('#appAdsOutput')) {
    $('#appAdsOutput').value = generateAppAdsTxt({
      admobAppId: proj.admobAppId || '',
    });
  }
}

function renderWorkspaceBuilds() {
  const list = $('#wsBuildsList');
  if (!list || !app.activeProject) return;
  const targetPkg = app.activeProject.packageName;
  const targetId = app.activeProject.id;
  const meta = readMeta();
  const filtered = (app.runs || []).filter((item) => {
    const m = meta[item.id];
    if (m && (m.packageName === targetPkg || m.projectId === targetId)) return true;
    return targetPkg && String(item.name || '').includes(targetPkg);
  });
  renderHistoryItems(filtered, list, $('#wsBuildsEmpty'));
}

/* ============ কী-স্টোর ও SHA-1/SHA-256 মডাল ============ */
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
      sha1: String(creds.sha1 || ''),
      sha256: String(creds.sha256 || ''),
    };

    setSecretRow('ksStorePassVal', app.activeKeystore.storePassword);
    setSecretRow('ksKeyPassVal', app.activeKeystore.keyPassword);
    $('#ksKeyAliasVal').textContent = app.activeKeystore.keyAlias || '—';
    $('#ksSha1Val').textContent = app.activeKeystore.sha1 || '—';
    $('#ksSha256Val').textContent = app.activeKeystore.sha256 || '—';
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

/* ============ বিল্ড ইতিহাস (কোনো স্টেপ টাইমলাইন নেই) ============ */
async function refreshHistory() {
  if (!app.gh || !app.repo) return;
  const sk = $('#historySkeleton');
  const showSk = $('#historyList').childElementCount === 0;
  if (showSk && sk) {
    sk.hidden = false;
    $('#historyEmpty').hidden = true;
  }
  try {
    const [runs, releases] = await Promise.all([app.gh.listRuns(app.repo), app.gh.listReleases(app.repo)]);
    app.releases = releases;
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

    app.runs = items;
    renderHistoryItems(items, $('#historyList'), $('#historyEmpty'));
    if (app.activeProject) renderWorkspaceBuilds();
  } finally {
    if (sk) sk.hidden = true;
  }
}

function statusOf(item) {
  if (item.status === 'queued_local') return [t('statusQueued'), 'warn is-live'];
  if (item.status !== 'completed') return [t('statusRunning'), 'warn is-live'];
  if (item.conclusion === 'success') return [t('statusDone'), 'ok'];
  return [t('statusFailed'), 'bad'];
}

function renderHistoryItems(items, list, emptyEl) {
  list.replaceChildren();
  if (emptyEl) emptyEl.hidden = items.length > 0;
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
    if (tone.includes('is-live')) {
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.setAttribute('aria-hidden', 'true');
      statusEl.appendChild(dot);
    }
    const statusLabel = document.createElement('span');
    statusLabel.textContent = label;
    statusEl.appendChild(statusLabel);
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

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'btn';
      qrBtn.textContent = t('qrInstallBtn');
      qrBtn.addEventListener('click', () => openQrModal(item.downloadApk));
      actions.appendChild(qrBtn);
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
  updatePwaInstallUI();
}

function logout() {
  clearSession();
  closeKeystoreModal();
  closeQrModal();
  closeArchiveConfirmModal();
  $('#newProjectOverlay').hidden = true;
  for (const timer of app.polls.values()) clearTimeout(timer);
  app.polls.clear();
  Object.assign(app, {
    token: null, gh: null, repo: null, user: null, repoList: null, tree: null,
    apps: [], archive: [], runs: [], releases: [], activeProject: null, pendingArchiveTarget: null,
    repackagingFrom: null, activeKeystore: null,
  });
  $('#tokenInput').value = '';
  clearUpdateMode();
  showScreen('login');
}

/* ============ ল্যান্ডিং পেজ ডুয়াল-মোড অ্যানিমেটেড শোকেস ============ */
const PIPELINE_PRESETS = {
  zip: { file: 'my-webapp.zip', sub: 'Web / Android ZIP', outTitle: 'Signed APK', outSub: 'app-release.apk' },
  website: { file: 'yourwebsite.com', sub: 'Live Website URL', outTitle: 'Signed APK', outSub: 'store-app.apk' },
  html: { file: 'index.html', sub: 'Static HTML Bundle', outTitle: 'Signed APK', outSub: 'offline-app.apk' },
  github: { file: 'owner/android-app', sub: 'GitHub Repository', outTitle: 'APK & AAB', outSub: 'bundle-release.aab' },
};
const PIPELINE_ORDER = ['zip', 'website', 'html', 'github'];
const PIPELINE_STAGES = ['GitHub Actions · Unpack', 'GitHub Actions · Gradle', 'GitHub Actions · Sign .jks'];

function renderPipelineMode(mode = 'zip', stageIdx = 0) {
  const stageGrid = $('#heroPipeline .pipe-stage-grid');
  if (!stageGrid) return;
  const preset = PIPELINE_PRESETS[mode] || PIPELINE_PRESETS.zip;
  stageGrid.dataset.activePipe = mode;

  const srcName = $('#pipeSourceName');
  const srcSub = $('#pipeSourceSub');
  const engStage = $('#pipeEngineStage');
  const outName = $('#pipeOutputName');
  const outSub = $('#pipeOutputSub');
  if (srcName) srcName.textContent = preset.file;
  if (srcSub) srcSub.textContent = preset.sub;
  if (engStage) engStage.textContent = PIPELINE_STAGES[stageIdx % PIPELINE_STAGES.length];
  if (outName) outName.textContent = preset.outTitle;
  if (outSub) outSub.textContent = preset.outSub;

  $$('.pipe-src-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.pipe === mode);
  });

  const srcNode = $('#heroPipeline .pipe-source');
  if (srcNode) {
    srcNode.classList.remove('is-swapping');
    void srcNode.offsetWidth;
    srcNode.classList.add('is-swapping');
  }
}

function setPipelineView(view = 'flow') {
  const isMorph = view === 'morph';
  const flowPane = $('#pipeViewFlow');
  const morphPane = $('#pipeViewMorph');
  if (flowPane) flowPane.hidden = isMorph;
  if (morphPane) morphPane.hidden = !isMorph;
  $$('.pipe-view-btn').forEach((btn) => {
    const active = btn.dataset.pipeview === (isMorph ? 'morph' : 'flow');
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function initHeroPipeline() {
  const wrap = $('#heroPipeline');
  if (!wrap) return;
  let pipeIdx = 0;
  let stageIdx = 0;
  let activeView = 'flow';
  let paused = false;
  let resumeTimer = null;

  const pauseBriefly = () => {
    paused = true;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { paused = false; }, 11000);
  };

  const syncCurrent = () => renderPipelineMode(PIPELINE_ORDER[pipeIdx], stageIdx);
  setPipelineView('flow');
  syncCurrent();

  $$('.pipe-view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeView = btn.dataset.pipeview === 'morph' ? 'morph' : 'flow';
      setPipelineView(activeView);
      pauseBriefly();
    });
  });

  $$('.pipe-src-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = PIPELINE_ORDER.indexOf(btn.dataset.pipe);
      if (idx >= 0) pipeIdx = idx;
      if (activeView !== 'flow') {
        activeView = 'flow';
        setPipelineView('flow');
      }
      pauseBriefly();
      syncCurrent();
    });
  });

  wrap.addEventListener('mouseenter', () => { paused = true; });
  wrap.addEventListener('mouseleave', () => { paused = false; });

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    let ticks = 0;
    setInterval(() => {
      if (paused || $('#loginScreen')?.hidden) return;
      ticks += 1;
      if (ticks % 4 === 0) {
        activeView = activeView === 'flow' ? 'morph' : 'flow';
        setPipelineView(activeView);
      }
      if (activeView === 'flow') {
        stageIdx = (stageIdx + 1) % PIPELINE_STAGES.length;
        if (stageIdx === 0) {
          pipeIdx = (pipeIdx + 1) % PIPELINE_ORDER.length;
        }
        syncCurrent();
      }
    }, 2800);
  }
  return syncCurrent;
}

/* ============ ইভেন্ট ============ */
initTheme();
updateOfflineUI();
populateLanguages();
const refreshPipelineLang = initHeroPipeline();

$('#themeToggle')?.addEventListener('click', (e) => {
  toggleThemeAnimated(e);
});

$('#tokenVisBtn')?.addEventListener('click', () => {
  const inp = $('#tokenInput');
  const btn = $('#tokenVisBtn');
  if (!inp || !btn) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  const key = show ? 'tokenHide' : 'tokenShow';
  btn.dataset.i18n = key;
  btn.textContent = t(key);
});

$('#pwaInstallBtn')?.addEventListener('click', async () => {
  if (!app.deferredInstallPrompt) return;
  app.deferredInstallPrompt.prompt();
  await app.deferredInstallPrompt.userChoice.catch(() => {});
  app.deferredInstallPrompt = null;
  updatePwaInstallUI();
});

$('#langSelect').addEventListener('change', (e) => {
  if (!LANGS.includes(e.target.value)) return;
  setLang(e.target.value);
  refreshPipelineLang?.();
  if (app.setupKey) setSetupScreen(app.setupKey.textKey, app.setupKey.btnKey);
  if (!$('#panel-projects').hidden) renderFilteredProjects();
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

/* Projects Home & New Project modal */
$('#projectSearch')?.addEventListener('input', renderFilteredProjects);
$$('#projectFilter .fchip').forEach((chip) => {
  chip.addEventListener('click', () => {
    $$('#projectFilter .fchip').forEach((c) => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    app.projectFilter = chip.dataset.filter || 'all';
    renderFilteredProjects();
  });
});

$('#newProjectBtn')?.addEventListener('click', () => {
  $('#npNameInput').value = '';
  $('#newProjectOverlay').hidden = false;
  setTimeout(() => $('#npNameInput').focus(), 100);
});
$('#appsEmptyNewBtn')?.addEventListener('click', () => $('#newProjectBtn')?.click());
$('#wsQuickPreviewBtn')?.addEventListener('click', openMobilePreview);
$('#previewCloseBtn')?.addEventListener('click', closeMobilePreview);
$('#previewBackdrop')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeMobilePreview();
});
$$('.pmode-btn').forEach((btn) => btn.addEventListener('click', () => setPreviewMode(btn.dataset.pmode)));
$('#npCloseBtn')?.addEventListener('click', () => { $('#newProjectOverlay').hidden = true; });
$('#newProjectOverlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) $('#newProjectOverlay').hidden = true;
});

$('#newProjectForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const rawName = $('#npNameInput').value.trim() || 'My App';
  const source = $('#newProjectForm').querySelector('input[name="npSource"]:checked')?.value || 'website';
  const pkg = suggestPackageName(rawName);
  const draft = {
    id: makeProjectSlug(`${rawName}-${Date.now().toString(36).slice(-4)}`),
    appName: rawName.slice(0, 40),
    packageName: pkg,
    versionName: '1.0.0',
    versionCode: 1,
    minSdk: 24,
    source,
    repoConfigMode: 'custom',
    url: '',
    html: source === 'html' ? HTML_STARTER_TEMPLATES.bio : '',
    outputFormat: 'apk',
    permissions: { ...DEFAULT_PERMISSIONS },
    themeColor: '#2563eb',
    splashEnabled: true,
    splashBgColor: '#2563eb',
    pullToRefresh: true,
    fullscreen: false,
    pinchZoom: true,
    exitConfirm: true,
    cleanUserAgent: false,
    r8Shrink: false,
    orientation: 'auto',
    externalLinks: 'in_app',
    bridgeEnabled: true,
    appLock: 'none',
    bottomNav: [],
    iconBgColor: '#2563eb',
    iconPadding: 10,
    iconShape: 'squircle',
    isDraft: true,
    updatedAt: new Date().toISOString(),
  };
  $('#newProjectOverlay').hidden = true;
  await persistDraftToRepo(draft);
  openProjectWorkspace(draft, 'source');
});

/* Workspace navigation & actions */
$('#backToProjectsBtn')?.addEventListener('click', () => showProjectsHome(true));
$('#wsCloneBtn')?.addEventListener('click', () => {
  if (app.activeProject) duplicateProject(snapshotFormAsDraft(app.activeProject));
});
$$('.ws-subtab').forEach((btn) => btn.addEventListener('click', () => showWorkspaceSubtab(btn.dataset.ws)));

$('#repoSyncRebuildBtn')?.addEventListener('click', () => {
  if (!app.activeProject) return;
  const nextCode = (Number(app.activeProject.versionCode) || 1) + 1;
  $('#versionCode').value = String(nextCode);
  $('#versionName').value = bumpVersionName($('#versionName').value);
  $('#repoSyncBanner').hidden = true;
  $('#buildSubmit').click();
});

$$('[data-tpl]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.tpl;
    if (HTML_STARTER_TEMPLATES[key]) {
      $('#htmlInput').value = HTML_STARTER_TEMPLATES[key];
      updatePhonePreview();
    }
  });
});

$('#addNavTabBtn')?.addEventListener('click', () => addBottomNavRow());

$$('#buildForm input[name="source"]').forEach((r) => r.addEventListener('change', syncSource));
$$('#buildForm input[name="repoConfigMode"]').forEach((r) => r.addEventListener('change', syncRepoConfigMode));
$$('#buildForm input[name="signingMode"]').forEach((r) => r.addEventListener('change', syncSigning));
$('#cancelUpdateBtn').addEventListener('click', clearUpdateMode);

$('#iconInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    app.loadedIconImg = await loadIconBitmapFromFile(file);
    refreshIconPreviews();
  } catch (err) {
    notify(errorText(err), true);
  }
});

['#appName', '#urlInput', '#htmlInput', '#themeColor', '#splashBgColor', '#splashBox', '#iconBgColor', '#iconPadding', '#iconShape']
  .forEach((sel) => $(sel)?.addEventListener('input', updatePhonePreview));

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

$('#saveDraftBtn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  setBusy(btn, true);
  try {
    const draft = snapshotFormAsDraft(app.activeProject);
    draft.isDraft = app.activeProject?.isDraft ?? true;
    await persistDraftToRepo(draft);
    app.activeProject = draft;
    $('#wsProjectTitle').textContent = draft.appName || draft.packageName || 'Project';
    notify(t('draftSaved'));
  } finally {
    setBusy(btn, false);
  }
});

$('#buildForm').addEventListener('input', (e) => {
  e.target?.classList?.remove('field-invalid');
});
$('#buildForm').addEventListener('change', (e) => {
  e.target?.classList?.remove('field-invalid');
});

$('#buildForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#buildError');
  err.textContent = '';
  $$('.field-invalid').forEach((el) => el.classList.remove('field-invalid'));
  const btn = $('#buildSubmit');
  setBusy(btn, true);
  try {
    const v = await collectValues(e.target);
    showPushModal(0.06, t('pushPreparing'));
    const { id, runLabel } = await startBuild(v);
    await new Promise((r) => setTimeout(r, 260));
    hidePushModal();
    clearUpdateMode();
    notify(t('buildStarted'));
    showWorkspaceSubtab('kit');
    await refreshHistory();
    watchBuild(id, runLabel);
  } catch (error) {
    hidePushModal();
    const msg = errorText(error);
    err.textContent = msg;
    notify(msg, true);
    if (error instanceof FieldValidationError && error.fieldSelector) {
      const targetEl = $(error.fieldSelector);
      const pane = targetEl?.closest('.ws-step-pane');
      if (pane?.dataset?.wspane) showWorkspaceSubtab(pane.dataset.wspane);
      if (targetEl) {
        targetEl.classList.add('field-invalid');
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => targetEl.focus?.(), 160);
      }
    } else {
      err.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } finally {
    hidePushModal();
    setBusy(btn, false);
  }
});

/* Play Store Kit & Developer Verification Files */
$('#featureTaglineInput')?.addEventListener('input', () => refreshStoreKitTools());
$('#privacyEmailInput')?.addEventListener('input', () => refreshStoreKitTools());
$('#devSha256Input')?.addEventListener('input', () => refreshStoreKitTools());

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('#kitExportIconBtn')?.addEventListener('click', async () => {
  const { bytes } = await renderAdaptiveIconPngBytes(512);
  downloadBlob(new Blob([bytes], { type: 'image/png' }), `${safePkgSlug($('#packageName').value || 'app')}-icon-512.png`);
});

$('#kitExportFeatureBtn')?.addEventListener('click', async () => {
  await refreshStoreKitTools();
  const fc = $('#featureCanvas');
  const blob = await new Promise((r) => fc.toBlob(r, 'image/png'));
  if (blob) downloadBlob(blob, `${safePkgSlug($('#packageName').value || 'app')}-feature-1024x500.png`);
});

$('#copyPolicyMdBtn')?.addEventListener('click', async () => {
  const proj = snapshotFormAsDraft(app.activeProject);
  const { md } = generatePrivacyPolicy({
    appName: proj.appName,
    packageName: proj.packageName,
    contactEmail: $('#privacyEmailInput')?.value?.trim() || 'support@example.com',
    permissions: proj.permissions,
    admobAppId: proj.admobAppId,
    hasFirebase: Boolean(app.activeProject?.hasFirebase),
  });
  if (await copyText(md)) notify(t('ksCopied'));
});

$('#copyPolicyHtmlBtn')?.addEventListener('click', async () => {
  const proj = snapshotFormAsDraft(app.activeProject);
  const { html } = generatePrivacyPolicy({
    appName: proj.appName,
    packageName: proj.packageName,
    contactEmail: $('#privacyEmailInput')?.value?.trim() || 'support@example.com',
    permissions: proj.permissions,
    admobAppId: proj.admobAppId,
    hasFirebase: Boolean(app.activeProject?.hasFirebase),
  });
  if (await copyText(html)) notify(t('ksCopied'));
});

$('#downloadPolicyBtn')?.addEventListener('click', () => {
  const proj = snapshotFormAsDraft(app.activeProject);
  const { html } = generatePrivacyPolicy({
    appName: proj.appName,
    packageName: proj.packageName,
    contactEmail: $('#privacyEmailInput')?.value?.trim() || 'support@example.com',
    permissions: proj.permissions,
    admobAppId: proj.admobAppId,
    hasFirebase: Boolean(app.activeProject?.hasFirebase),
  });
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'privacy-policy.html');
});

$('#copyAssetLinksBtn')?.addEventListener('click', async () => {
  const val = $('#assetLinksOutput')?.value || '';
  if (val && await copyText(val)) notify(t('ksCopied'));
});
$('#dlAssetLinksBtn')?.addEventListener('click', () => {
  const val = $('#assetLinksOutput')?.value || '';
  if (val) downloadBlob(new Blob([val], { type: 'application/json;charset=utf-8' }), 'assetlinks.json');
});
$('#copyAppAdsBtn')?.addEventListener('click', async () => {
  const val = $('#appAdsOutput')?.value || '';
  if (val && await copyText(val)) notify(t('ksCopied'));
});
$('#dlAppAdsBtn')?.addEventListener('click', () => {
  const val = $('#appAdsOutput')?.value || '';
  if (val) downloadBlob(new Blob([val], { type: 'text/plain;charset=utf-8' }), 'app-ads.txt');
});

$('#wsKeystoreBtn')?.addEventListener('click', () => {
  if (app.activeProject) openKeystoreModal(app.activeProject);
});
$('#wsRenamePkgBtn')?.addEventListener('click', () => {
  if (app.activeProject) enterRepackageMode(app.activeProject);
});

$('#refreshApps').addEventListener('click', () => refreshApps().catch((e) => notify(errorText(e), true)));
$('#refreshHistory').addEventListener('click', () => refreshHistory().catch((e) => notify(errorText(e), true)));

/* QR, Keystore & Archive confirmation modals */
$('#confirmArchiveCloseBtn')?.addEventListener('click', closeArchiveConfirmModal);
$('#confirmArchiveCancelBtn')?.addEventListener('click', closeArchiveConfirmModal);
$('#confirmArchiveOverlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeArchiveConfirmModal();
});
$('#confirmArchiveBtn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const target = app.pendingArchiveTarget;
  if (!target) {
    closeArchiveConfirmModal();
    return;
  }
  setBusy(btn, true);
  try {
    await archiveProject(target);
  } finally {
    setBusy(btn, false);
  }
});

$('#qrCloseBtn')?.addEventListener('click', closeQrModal);
$('#qrOverlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeQrModal();
});

$('#ksCloseBtn')?.addEventListener('click', closeKeystoreModal);
$('#keystoreOverlay')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeKeystoreModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#confirmArchiveOverlay')?.hidden) closeArchiveConfirmModal();
    if (!$('#keystoreOverlay')?.hidden) closeKeystoreModal();
    if (!$('#qrOverlay')?.hidden) closeQrModal();
    if (!$('#newProjectOverlay')?.hidden) $('#newProjectOverlay').hidden = true;
    closeMobilePreview();
  }
});
$('#ksDownloadBtn')?.addEventListener('click', () => {
  if (!app.activeKeystore?.bytes) return;
  downloadBlob(new Blob([app.activeKeystore.bytes], { type: 'application/octet-stream' }), `${app.activeKeystore.safePkg}.jks`);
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
