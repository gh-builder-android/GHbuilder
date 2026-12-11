import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGitHub, GitHubError } from '../js/github.js';

test('downloadReleaseAsset sends Bearer auth with octet-stream and omits non-safelisted API version header', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const fakeBlob = new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], { type: 'application/octet-stream' });

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      async blob() {
        return fakeBlob;
      },
    };
  };

  try {
    const gh = createGitHub('ghp_test_token_123');
    const result = await gh.downloadReleaseAsset('https://api.github.com/repos/a/b/releases/assets/42');
    assert.equal(result, fakeBlob);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.github.com/repos/a/b/releases/assets/42');
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(calls[0].init.credentials, 'omit');
    assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
    assert.equal(calls[0].init.headers.Accept, 'application/octet-stream');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer ghp_test_token_123');
    assert.equal(calls[0].init.headers['X-GitHub-Api-Version'], undefined);

    await gh.downloadReleaseAsset('/repos/a/b/releases/assets/99');
    assert.equal(calls[1].url, 'https://api.github.com/repos/a/b/releases/assets/99');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('downloadReleaseAsset throws GitHubError on 401/403/404 responses', async () => {
  const originalFetch = globalThis.fetch;
  let nextStatus = 401;
  let nextBody = { message: 'Bad credentials' };

  globalThis.fetch = async () => ({
    ok: false,
    status: nextStatus,
    async json() {
      return nextBody;
    },
  });

  try {
    const gh = createGitHub('bad-token');

    await assert.rejects(
      () => gh.downloadReleaseAsset('https://api.github.com/repos/a/b/releases/assets/42'),
      (err) => err instanceof GitHubError && err.status === 401,
    );

    nextStatus = 403;
    nextBody = {};
    await assert.rejects(
      () => gh.downloadReleaseAsset('https://api.github.com/repos/a/b/releases/assets/42'),
      (err) => err instanceof GitHubError && err.status === 403,
    );

    nextStatus = 404;
    nextBody = { message: 'Not Found' };
    await assert.rejects(
      () => gh.downloadReleaseAsset('https://api.github.com/repos/a/b/releases/assets/42'),
      (err) => err instanceof GitHubError && err.status === 404 && err.message === 'Not Found',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('index.html CSP connect-src allows githubusercontent redirects and contains two-option download modal', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const match = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(match, 'CSP meta tag missing');
  const connectSrc = match[1].split(';').map((d) => d.trim()).find((d) => d.startsWith('connect-src '));
  assert.ok(connectSrc, 'connect-src directive missing');
  assert.ok(connectSrc.includes('https://api.github.com'), 'connect-src must allow api.github.com');
  assert.ok(connectSrc.includes('https://*.githubusercontent.com'), 'connect-src must allow *.githubusercontent.com');
  assert.match(html, /id="downloadOverlay"/);
  assert.match(html, /id="dlDirectBtn"/);
  assert.match(html, /id="dlApiBtn"/);
});

test('downloadReleaseAsset prefers CORS-free git/blobs raw URL when available and wraps CORS TypeError', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const fakeBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' });

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (String(url).includes('/git/blobs/')) {
      return { ok: true, status: 200, async blob() { return fakeBlob; } };
    }
    throw new TypeError('Failed to fetch');
  };

  try {
    const gh = createGitHub('ghp_token');
    const out = await gh.downloadReleaseAsset(
      'https://api.github.com/repos/a/b/releases/assets/42',
      'https://api.github.com/repos/a/b/git/blobs/0123456789abcdef0123456789abcdef01234567',
    );
    assert.equal(out, fakeBlob);
    assert.equal(calls[0].url, 'https://api.github.com/repos/a/b/git/blobs/0123456789abcdef0123456789abcdef01234567');
    assert.equal(calls[0].init.headers.Accept, 'application/vnd.github.raw+json');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer ghp_token');

    await assert.rejects(
      () => gh.downloadReleaseAsset('https://api.github.com/repos/a/b/releases/assets/42', null),
      (err) => err instanceof GitHubError && err.status === 0 && err.message === 'CORS_ASSET_BLOCKED',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

