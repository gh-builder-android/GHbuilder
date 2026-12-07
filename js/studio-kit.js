/**
 * GHbuilder Client Studio Kit (Zero External Dependencies, CSP-safe):
 * 1. ISO 18004 QR Code Matrix + Crisp SVG renderer (Byte mode, EC Level L, Versions 1–10)
 * 2. Adaptive Icon 512x512 Canvas Compositor & Exporter
 * 3. Play Console 1024x500 Feature Graphic Canvas Exporter
 * 4. Tailored Privacy Policy HTML / Markdown Generator
 * 5. Mobile-ready HTML Starter Templates
 */

/* ===================== 1. PURE JS QR GENERATOR ===================== */
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(deg) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < deg; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j += 1) {
      res[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return res.subarray(data.length);
}

// Version specs (EC Level L) — total codewords, ecPerBlock, blocks: [count, dataCodewords]
const QR_VER_L = [
  null,
  { size: 21, total: 26, ecPer: 7, blocks: [[1, 19]], align: [] },
  { size: 25, total: 44, ecPer: 10, blocks: [[1, 34]], align: [6, 18] },
  { size: 29, total: 70, ecPer: 15, blocks: [[1, 55]], align: [6, 22] },
  { size: 33, total: 100, ecPer: 20, blocks: [[1, 80]], align: [6, 26] },
  { size: 37, total: 134, ecPer: 26, blocks: [[1, 108]], align: [6, 30] },
  { size: 41, total: 172, ecPer: 18, blocks: [[2, 68]], align: [6, 34] },
  { size: 45, total: 196, ecPer: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { size: 49, total: 242, ecPer: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { size: 53, total: 292, ecPer: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { size: 57, total: 346, ecPer: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
];

function bchFormatInfo(mask) {
  // EC Level L = 01
  const data = (1 << 3) | (mask & 7);
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersionInfo(ver) {
  let rem = ver << 12;
  for (let i = 5; i >= 0; i -= 1) {
    if ((rem >> (i + 12)) & 1) rem ^= 0x1f25 << i;
  }
  return (ver << 12) | rem;
}

function drawFinder(grid, res, r0, c0) {
  const n = grid.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark =
        inBox &&
        (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      grid[r][c] = dark ? 1 : 0;
      res[r][c] = 1;
    }
  }
}

function drawAlign(grid, res, r0, c0) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      grid[r0 + dr][c0 + dc] = dark ? 1 : 0;
      res[r0 + dr][c0 + dc] = 1;
    }
  }
}

function maskCond(mask, r, c) {
  switch (mask) {
    case 0: return ((r + c) & 1) === 0;
    case 1: return (r & 1) === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return ((Math.floor(r / 2) + Math.floor(c / 3)) & 1) === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid) {
  const n = grid.length;
  let score = 0;
  for (let r = 0; r < n; r += 1) {
    let runH = 1;
    let runV = 1;
    for (let c = 1; c < n; c += 1) {
      if (grid[r][c] === grid[r][c - 1]) runH += 1;
      else {
        if (runH >= 5) score += 3 + (runH - 5);
        runH = 1;
      }
      if (grid[c][r] === grid[c - 1][r]) runV += 1;
      else {
        if (runV >= 5) score += 3 + (runV - 5);
        runV = 1;
      }
    }
    if (runH >= 5) score += 3 + (runH - 5);
    if (runV >= 5) score += 3 + (runV - 5);
  }
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

export function buildQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let ver = 0;
  for (let v = 1; v < QR_VER_L.length; v += 1) {
    const spec = QR_VER_L[v];
    const cap = spec.blocks.reduce((sum, [cnt, dc]) => sum + cnt * dc, 0);
    const headerBytes = v >= 10 ? 3 : 2; // 4-bit mode + 8/16-bit len + 4-bit term ~= 2..3 bytes
    if (bytes.length + headerBytes <= cap) {
      ver = v;
      break;
    }
  }
  if (!ver) throw new Error('QR data too long');

  const spec = QR_VER_L[ver];
  const dataCap = spec.blocks.reduce((sum, [cnt, dc]) => sum + cnt * dc, 0);
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) val = (val << 1) | bits[i + b];
    dataBytes[i >> 3] = val;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length >> 3, p = 0; i < dataCap; i += 1, p ^= 1) {
    dataBytes[i] = padBytes[p];
  }

  // Split blocks & compute ECC
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, dc] of spec.blocks) {
    for (let b = 0; b < count; b += 1) {
      const blk = dataBytes.subarray(offset, offset + dc);
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, spec.ecPer));
      offset += dc;
    }
  }

  const interleaved = [];
  const maxDc = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDc; i += 1) {
    for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPer; i += 1) {
    for (const ec of ecBlocks) if (i < ec.length) interleaved.push(ec[i]);
  }

  const n = spec.size;
  const baseGrid = Array.from({ length: n }, () => new Uint8Array(n));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  drawFinder(baseGrid, reserved, 0, 0);
  drawFinder(baseGrid, reserved, 0, n - 7);
  drawFinder(baseGrid, reserved, n - 7, 0);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      drawAlign(baseGrid, reserved, r, c);
    }
  }

  for (let i = 8; i < n - 8; i += 1) {
    const bit = i % 2 === 0 ? 1 : 0;
    baseGrid[6][i] = bit;
    reserved[6][i] = 1;
    baseGrid[i][6] = bit;
    reserved[i][6] = 1;
  }
  baseGrid[n - 8][8] = 1;
  reserved[n - 8][8] = 1;

  // Format + Version placeholders
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][n - 1 - i] = 1;
    reserved[n - 1 - i][8] = 1;
  }
  if (ver >= 7) {
    const vbits = bchVersionInfo(ver);
    for (let i = 0; i < 18; i += 1) {
      const bit = (vbits >> i) & 1;
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      baseGrid[r][c] = bit;
      reserved[r][c] = 1;
      baseGrid[c][r] = bit;
      reserved[c][r] = 1;
    }
  }

  // Place data bits zig-zag
  const bitStream = [];
  for (const b of interleaved) {
    for (let i = 7; i >= 0; i -= 1) bitStream.push((b >> i) & 1);
  }
  let bi = 0;
  let dirUp = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < n; step += 1) {
      const r = dirUp ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (!reserved[r][c]) {
          baseGrid[r][c] = bi < bitStream.length ? bitStream[bi] : 0;
          bi += 1;
        }
      }
    }
    dirUp = !dirUp;
  }

  // Try all 8 masks, pick lowest penalty
  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m += 1) {
    const g = baseGrid.map((row) => new Uint8Array(row));
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (!reserved[r][c] && maskCond(m, r, c)) g[r][c] ^= 1;
      }
    }
    const fmt = bchFormatInfo(m);
    for (let i = 0; i < 15; i += 1) {
      const bit = (fmt >> i) & 1;
      if (i < 6) g[8][i] = bit;
      else if (i < 8) g[8][i + 1] = bit;
      else g[8][n - 15 + i] = bit;

      if (i < 8) g[n - 1 - i][8] = bit;
      else if (i < 9) g[7][8] = bit;
      else g[14 - i][8] = bit;
    }
    const sc = penaltyScore(g);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = g;
    }
  }
  return bestGrid;
}

export function renderQrSvgElement(text, sizePx = 220) {
  const matrix = buildQrMatrix(text);
  const n = matrix.length;
  const quiet = 3;
  const dim = n + quiet * 2;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${dim} ${dim}`);
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR Code');

  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', String(dim));
  bg.setAttribute('height', String(dim));
  bg.setAttribute('fill', '#ffffff');
  bg.setAttribute('rx', '1.5');
  svg.appendChild(bg);

  let d = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
    }
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#0f172a');
  svg.appendChild(path);
  return svg;
}

/* ===================== 2. ADAPTIVE ICON COMPOSITOR ===================== */
export function drawAdaptiveIconCanvas(canvas, img, opts = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width || 512;
  const bg = /^#[0-9a-fA-F]{6}$/.test(opts.bgColor || '') ? opts.bgColor : '#2563eb';
  const paddingPct = Math.max(0, Math.min(28, Number(opts.paddingPct ?? 12)));
  const shape = opts.shape || 'squircle';
  const appName = String(opts.appName || 'App').trim() || 'App';

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
  } else if (shape === 'rounded') {
    const r = size * 0.22;
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, r);
    ctx.clip();
  }

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const inset = (size * paddingPct) / 100;
  const drawSize = size - inset * 2;
  if (img) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const side = Math.min(iw, ih);
    const sx = Math.max(0, (iw - side) / 2);
    const sy = Math.max(0, (ih - side) / 2);
    ctx.drawImage(img, sx, sy, side, side, inset, inset, drawSize, drawSize);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.font = `800 ${Math.round(size * 0.36)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const letter = appName.slice(0, 2).toUpperCase();
    ctx.fillText(letter, size / 2, size * 0.52);
  }
  ctx.restore();
}

/* ===================== 3. FEATURE GRAPHIC 1024x500 ===================== */
export function drawFeatureGraphicCanvas(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = 1024;
  const h = 500;
  canvas.width = w;
  canvas.height = h;

  const primary = /^#[0-9a-fA-F]{6}$/.test(opts.themeColor || '') ? opts.themeColor : '#2563eb';
  const title = String(opts.appName || 'My Android App').trim().slice(0, 36) || 'My Android App';
  const subtitle = String(opts.tagline || 'Fast, native-ready Android experience').trim().slice(0, 72);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a0f1d');
  grad.addColorStop(0.6, '#111c36');
  grad.addColorStop(1, primary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 48; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 48; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Accent emblem card on right
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(720, 85, 224, 330, 32);
  ctx.fill();
  ctx.stroke();

  if (opts.iconCanvas) {
    ctx.beginPath();
    ctx.roundRect(762, 130, 140, 140, 32);
    ctx.clip();
    ctx.drawImage(opts.iconCanvas, 762, 130, 140, 140);
  }
  ctx.restore();

  // Headline + Subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title, 76, 155, 600);

  ctx.fillStyle = 'rgba(230,236,247,0.82)';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 76, 236, 600);

  // Clean pill-free bar accent
  ctx.fillStyle = primary;
  ctx.fillRect(76, 124, 68, 6);
}

/* ===================== 4. PRIVACY POLICY GENERATOR ===================== */
export function generatePrivacyPolicy({
  appName = 'My App',
  packageName = 'com.example.app',
  contactEmail = 'support@example.com',
  permissions = {},
  admobAppId = '',
  hasFirebase = false,
} = {}) {
  const safeName = String(appName || 'My App').trim();
  const safePkg = String(packageName || 'com.example.app').trim();
  const safeEmail = String(contactEmail || 'support@example.com').trim();
  const today = new Date().toISOString().slice(0, 10);

  const usedPerms = [];
  if (permissions.camera) usedPerms.push('Camera — only when you actively scan, capture photos, or grant media access in-app.');
  if (permissions.microphone) usedPerms.push('Microphone — only when voice/audio input features are triggered by you.');
  if (permissions.location) usedPerms.push('Location (GPS) — only when location-aware features are requested by you.');
  if (permissions.storage) usedPerms.push('Storage & Downloads — to upload files or save downloaded files directly to your device.');
  if (permissions.notifications) usedPerms.push('Notifications — to deliver relevant alerts on Android 13 and newer devices.');
  if (!usedPerms.length) usedPerms.push('Internet access only — no sensitive hardware permissions (camera, microphone, or GPS) are requested.');

  const sdks = [];
  if (admobAppId) sdks.push('Google AdMob (Advertising identifiers & ad delivery metrics)');
  if (hasFirebase) sdks.push('Google Firebase Cloud Messaging (Push token for notification delivery)');

  const md = [
    `# Privacy Policy for ${safeName}`,
    '',
    `**Effective Date:** ${today}  `,
    `**Package ID:** \`${safePkg}\``,
    '',
    `This Privacy Policy explains how **${safeName}** handles user information.`,
    '',
    '## 1. Device Permissions',
    ...usedPerms.map((p) => `- ${p}`),
    '',
    '## 2. Third-Party Services',
    ...(sdks.length ? sdks.map((s) => `- ${s}`) : ['- No third-party ad or analytics tracking SDKs are bundled by default.']),
    '',
    '## 3. Data Storage & Retention',
    'Local browsing cookies, cache, or offline state remain strictly on your device and can be cleared anytime from Android App Settings.',
    '',
    '## 4. Children’s Privacy',
    `${safeName} does not knowingly collect personal information from children under 13 without parental consent.`,
    '',
    '## 5. Contact Us',
    `For privacy questions or removal requests, contact: **${safeEmail}**`,
  ].join('\n');

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Privacy Policy — ${esc(safeName)}</title>
  <style>body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:32px auto;padding:0 18px;line-height:1.65;color:#0f172a}h1{margin-bottom:4px}h2{margin-top:26px}</style>
</head>
<body>
  <h1>Privacy Policy for ${esc(safeName)}</h1>
  <p><strong>Effective Date:</strong> ${today}<br /><strong>Package ID:</strong> <code>${esc(safePkg)}</code></p>
  <p>This Privacy Policy explains how <strong>${esc(safeName)}</strong> handles user information.</p>
  <h2>1. Device Permissions</h2>
  <ul>${usedPerms.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
  <h2>2. Third-Party Services</h2>
  <ul>${(sdks.length ? sdks : ['No third-party ad or analytics tracking SDKs are bundled by default.']).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  <h2>3. Data Storage &amp; Retention</h2>
  <p>Local storage, cookies, and offline files stay on your device and can be cleared anytime in Android App Settings.</p>
  <h2>4. Children’s Privacy</h2>
  <p>${esc(safeName)} does not knowingly collect personal information from children under 13 without parental consent.</p>
  <h2>5. Contact Us</h2>
  <p>For privacy inquiries or requests, contact: <a href="mailto:${esc(safeEmail)}">${esc(safeEmail)}</a></p>
</body>
</html>`;

  return { md, html };
}

/* ===================== 5. STARTER HTML TEMPLATES ===================== */
export const HTML_STARTER_TEMPLATES = Object.freeze({
  bio: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Link Hub</title>
  <style>
    :root{color-scheme:light dark;--bg:#0f172a;--card:#1e293b;--ink:#f8fafc;--acc:#3b82f6}
    body{margin:0;min-height:100vh;font-family:system-ui,sans-serif;background:var(--bg);color:var(--ink);display:grid;place-items:center;padding:20px}
    .wrap{width:100%;max-width:380px;text-align:center}
    .avatar{width:84px;height:84px;border-radius:24px;background:var(--acc);display:grid;place-items:center;margin:0 auto 14px;font-size:32px;font-weight:800}
    h1{margin:0 0 6px;font-size:22px} p{margin:0 0 22px;opacity:.75;font-size:14px}
    .link{display:block;padding:15px;margin:10px 0;border-radius:14px;background:var(--card);color:inherit;text-decoration:none;font-weight:600;border:1px solid rgba(255,255,255,.08)}
    button.link{width:100%;font:inherit;font-weight:600;cursor:pointer;background:var(--acc);border:0}
  </style>
</head>
<body>
  <main class="wrap">
    <div class="avatar">A</div>
    <h1>Creator Name</h1>
    <p>Designer, Developer & Digital Maker</p>
    <a class="link" href="https://example.com">Portfolio Website</a>
    <a class="link" href="https://youtube.com">YouTube Channel</a>
    <a class="link" href="mailto:hello@example.com">Contact Me</a>
    <button class="link" onclick="window.GHBridge && GHBridge.share('Check my links', 'Visit my app', location.href)">Share App</button>
  </main>
</body>
</html>`,

  business: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Business Store</title>
  <style>
    body{margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:18px}
    .hero{background:#1d4ed8;color:#fff;padding:24px 20px;border-radius:18px;margin-bottom:16px}
    .hero h1{margin:0 0 6px;font-size:22px} .hero p{margin:0;opacity:.9;font-size:14px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .card{background:#fff;padding:16px;border-radius:14px;border:1px solid #e2e8f0}
    .card h3{margin:0 0 4px;font-size:15px} .card small{color:#475569}
    .cta{display:block;margin-top:18px;text-align:center;background:#0f172a;color:#fff;padding:14px;border-radius:12px;text-decoration:none;font-weight:700}
  </style>
</head>
<body>
  <section class="hero">
    <h1>Fresh Mart Express</h1>
    <p>Daily groceries & fast home delivery in 30 minutes.</p>
  </section>
  <section class="grid">
    <div class="card"><h3>Fresh Produce</h3><small>Farm direct daily</small></div>
    <div class="card"><h3>Bakery & Dairy</h3><small>Morning warm stock</small></div>
    <div class="card"><h3>Snacks & Drinks</h3><small>Instant chilled delivery</small></div>
    <div class="card"><h3>24/7 Support</h3><small>Live order tracking</small></div>
  </section>
  <a class="cta" href="tel:+1234567890">Call Now to Order</a>
</body>
</html>`,

  utility: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Quick Notes</title>
  <style>
    body{margin:0;font-family:system-ui,sans-serif;background:#f1f5f9;color:#0f172a;padding:18px}
    h1{margin:0 0 12px;font-size:20px}
    .row{display:flex;gap:8px;margin-bottom:14px}
    input{flex:1;padding:12px;border-radius:10px;border:1px solid #cbd5e1;font-size:15px}
    button{padding:12px 16px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-weight:600}
    ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}
    li{background:#fff;padding:12px 14px;border-radius:12px;border:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}
  </style>
</head>
<body>
  <h1>Offline Quick Notes</h1>
  <div class="row">
    <input id="inp" placeholder="Write a note..." />
    <button onclick="addNote()">Add</button>
  </div>
  <ul id="list"></ul>
  <script>
    var KEY='ghb_notes_v1';
    var items=JSON.parse(localStorage.getItem(KEY)||'[]');
    function render(){
      var ul=document.getElementById('list');ul.innerHTML='';
      items.forEach(function(t,i){
        var li=document.createElement('li');
        var span=document.createElement('span');span.textContent=t;
        var del=document.createElement('button');del.textContent='Done';
        del.onclick=function(){items.splice(i,1);save();};
        li.append(span,del);ul.appendChild(li);
      });
    }
    function save(){localStorage.setItem(KEY,JSON.stringify(items));render();}
    function addNote(){var el=document.getElementById('inp');if(!el.value.trim())return;items.unshift(el.value.trim());el.value='';save();}
    render();
  </script>
</body>
</html>`,
});

/* ===================== 6. DEVELOPER FILES (ASSETLINKS & APP-ADS) ===================== */
export function generateAssetLinksJson({ packageName = 'com.example.app', sha256 = '' } = {}) {
  const pkg = String(packageName || 'com.example.app').trim();
  const fp = String(sha256 || '').trim() || '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';
  return `${JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: [fp.toUpperCase()],
        },
      },
    ],
    null,
    2,
  )}\n`;
}

export function generateAppAdsTxt({ admobAppId = '', sellerId = 'pub-0000000000000000' } = {}) {
  const m = /^ca-app-pub-(\d{16})~\d{10}$/.exec(String(admobAppId || '').trim());
  const pubId = m ? `pub-${m[1]}` : sellerId;
  return `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
}
