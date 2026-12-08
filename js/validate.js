/** ইনপুট যাচাই ও স্বাভাবিকীকরণের নিয়ম। */

export const LIMITS = Object.freeze({
  CHUNK_BYTES: 20 * 1024 * 1024,
});

export const ALLOWED_MIN_SDK = Object.freeze([21, 23, 24, 26, 28, 30, 33, 34]);
export const ALLOWED_ORIENTATIONS = Object.freeze(['auto', 'portrait', 'landscape']);

export const DEFAULT_PERMISSIONS = Object.freeze({
  internet: true,
  camera: false,
  microphone: false,
  location: false,
  storage: false,
  notifications: false,
});

const JAVA_KEYWORDS = new Set([
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
  'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
  'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native',
  'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp',
  'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void',
  'volatile', 'while', 'true', 'false', 'null',
]);

export const VERSION_RE = /^\d{1,3}(\.\d{1,3}){0,2}$/;
export const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
export const ADMOB_APP_RE = /^ca-app-pub-\d{16}~\d{10}$/;
export const ADMOB_UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const PKG_SEGMENT = /^[a-z][a-z0-9_]*$/;

export function isValidPackageName(name) {
  if (typeof name !== 'string' || name.length > 120) return false;
  const parts = name.split('.');
  return parts.length >= 2 && parts.every((p) => PKG_SEGMENT.test(p) && !JAVA_KEYWORDS.has(p));
}

export function normalizeVersionCode(raw) {
  const n = Number.parseInt(String(raw ?? '1'), 10);
  if (!Number.isFinite(n) || n < 1 || n > 2100000000) return null;
  return n;
}

export function normalizeHexColor(raw, fallback = '#2563eb') {
  const s = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

export function normalizeOrientation(raw) {
  const s = String(raw || 'auto').trim().toLowerCase();
  return ALLOWED_ORIENTATIONS.includes(s) ? s : 'auto';
}

export function makeProjectSlug(raw) {
  return (
    String(raw || 'project')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'project'
  );
}

export function makeRunLabel(packageName, versionCode, buildId) {
  const safePkg = String(packageName || 'app')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'app';
  const vc = normalizeVersionCode(versionCode) ?? 1;
  const tag = String(buildId || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 6) || 'build';
  return `${safePkg}-v${vc}-${tag}`;
}

export function parseGithubRepoRef(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const stripped = s
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = stripped.split('/');
  if (parts.length < 2) return null;
  const full = `${parts[0]}/${parts[1]}`;
  return REPO_RE.test(full) ? full : null;
}

export function isSafeBranch(branch) {
  return (
    typeof branch === 'string' &&
    branch.length > 0 &&
    branch.length <= 200 &&
    /^[A-Za-z0-9._/-]+$/.test(branch) &&
    !branch.includes('..') &&
    !branch.startsWith('/') &&
    !branch.endsWith('/')
  );
}

/** স্কিম না থাকলে https:// যোগ করে URL স্বাভাবিক করে। */
export function normalizeWebsiteUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** ওয়েবসাইট URL: https বা http, বৈধ hostname, credential নয়। */
export function isValidWebsiteUrl(raw) {
  const normalized = normalizeWebsiteUrl(raw);
  if (!normalized || normalized.length > 2048) return false;
  try {
    const u = new URL(normalized);
    return (
      (u.protocol === 'https:' || u.protocol === 'http:') &&
      !u.username &&
      !u.password &&
      Boolean(u.hostname) &&
      u.hostname.includes('.') &&
      !/^(localhost|127\.|0\.0\.0\.0|\[)/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export function normalizeDeepLinkScheme(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  return /^[a-z][a-z0-9+.-]{1,30}$/.test(s) ? s : '';
}

export function normalizeDeepLinkHost(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!s) return '';
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : '';
}

export function normalizeBottomTabs(tabs) {
  if (!Array.isArray(tabs)) return [];
  const out = [];
  for (const item of tabs) {
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || '').trim().slice(0, 20);
    const url = String(item.url || '').trim().slice(0, 512);
    const icon = ['home', 'search', 'cart', 'user', 'news', 'star'].includes(item.icon) ? item.icon : 'home';
    if (label && url) out.push({ label, url, icon });
    if (out.length >= 5) break;
  }
  return out;
}

/** Repo-র ভেতরের path নিরাপদ কি না। অবৈধ হলে null। */
export function normalizeRepoPath(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return null;
  if (raw.includes('\0') || raw.includes('\\') || raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return null;
  const parts = [];
  for (const part of raw.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..' || part.length > 255 || /[\x00-\x1f\x7f]/.test(part)) return null;
    parts.push(part);
  }
  return parts.length > 0 ? parts.join('/') : null;
}

/** PNG signature আছে এবং অন্তত 192x192 বর্গাকার। */
export function isPng(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 24) return false;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!sig.every((b, i) => bytes[i] === b)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width >= 192 && width === height;
}

export function isZip(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return false;
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  return (
    (bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[2] === 0x05 && bytes[3] === 0x06) ||
    (bytes[2] === 0x07 && bytes[3] === 0x08)
  );
}

export const ALLOWED_NAV_STYLES = Object.freeze(['classic', 'floating']);
export const ALLOWED_OFFLINE_MODES = Object.freeze(['card', 'cache_first']);
export const ALLOWED_BUILD_VARIANTS = Object.freeze(['release', 'debug']);

export function normalizeAllowedDomains(raw) {
  const tokens = Array.isArray(raw)
    ? raw
    : String(raw || '').split(/[\s,;]+/);
  const out = [];
  const seen = new Set();
  for (const item of tokens) {
    let s = String(item || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '');
    if (!s) continue;
    const wildcard = s.startsWith('*.');
    if (wildcard) s = s.slice(2);
    s = s.replace(/^\.+|\.+$/g, '');
    if (!s || s.length > 253 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) continue;
    const finalHost = wildcard ? `*.${s}` : s;
    if (!seen.has(finalHost)) {
      seen.add(finalHost);
      out.push(finalHost);
      if (out.length >= 25) break;
    }
  }
  return out;
}

export function normalizeBottomNavStyle(raw) {
  const s = String(raw || 'classic').trim().toLowerCase();
  return ALLOWED_NAV_STYLES.includes(s) ? s : 'classic';
}

export function normalizeOfflineMode(raw) {
  const s = String(raw || 'card').trim().toLowerCase();
  return ALLOWED_OFFLINE_MODES.includes(s) ? s : 'card';
}

export function normalizeBuildVariant(raw) {
  const s = String(raw || 'release').trim().toLowerCase();
  return ALLOWED_BUILD_VARIANTS.includes(s) ? s : 'release';
}

export function normalizeHttpsOptionalUrl(raw) {
  const s = String(raw || '').trim().slice(0, 512);
  if (!s) return '';
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '';
  } catch {
    return '';
  }
}

export const ARCHIVE_RETENTION_DAYS = 15;
export const ARCHIVE_RETENTION_MS = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function getArchiveStatus(archivedAt, nowMs = Date.now()) {
  const startMs = Date.parse(String(archivedAt || ''));
  if (!Number.isFinite(startMs)) {
    const expiresMs = nowMs + ARCHIVE_RETENTION_MS;
    return {
      expired: false,
      remainingMs: ARCHIVE_RETENTION_MS,
      daysLeft: ARCHIVE_RETENTION_DAYS,
      expiresAt: new Date(expiresMs).toISOString(),
    };
  }
  const expiresMs = startMs + ARCHIVE_RETENTION_MS;
  const remainingMs = Math.max(0, expiresMs - nowMs);
  return {
    expired: remainingMs <= 0,
    remainingMs,
    daysLeft: remainingMs <= 0 ? 0 : Math.ceil(remainingMs / 86400000),
    expiresAt: new Date(expiresMs).toISOString(),
  };
}

export function partitionArchivedItems(items, nowMs = Date.now()) {
  const active = [];
  const expired = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== 'object') continue;
    const status = getArchiveStatus(item.archivedAt, nowMs);
    if (status.expired) expired.push(item);
    else active.push(item);
  }
  return { active, expired };
}

