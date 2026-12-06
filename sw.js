/*
 * ポケット奏楽 ―『讃美歌21』の伴奏に（非公式）— service worker
 *
 * 役割：圏外でも開いて伴奏を鳴らせるように、必要なファイルを端末に保存する。
 *
 *   保存先（キャッシュ）と方針
 *   - shell : index.html・manifest・アイコン
 *             index.html は「まずネット、つながらなければ保存分」（更新がすぐ届くように）
 *   - lib   : 再生ライブラリ（jsDelivr）と音色データ（Google のサーバー）、
 *             題字用の明朝体（Google Fonts）
 *             URL に版が入っているので「保存分を優先」
 *   - midi  : MIDI ファイル … 「保存分ですぐ鳴らし、裏で最新版に取り替える」
 *             同じ名前で直したファイルは、次に鳴らしたときから新しい版になる
 *             midi/index.json（一覧）… 「まずネット、つながらなければ保存分」
 *
 * このファイルの処理を変えたときは、VERSION を上げてください。
 * index.html や MIDI を更新しただけなら、VERSION を上げる必要はありません。
 */
const VERSION = 'v3';
const SHELL_CACHE = `shell-${VERSION}`;
const LIB_CACHE = 'lib-v1';
const MIDI_CACHE = 'midi-v1';
const KEEP = [SHELL_CACHE, LIB_CACHE, MIDI_CACHE];

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

// 再生ライブラリ（index.html の <script> と同じ URL にすること）
const LIB_FILES = [
  'https://cdn.jsdelivr.net/combine/npm/tone@14.7.58,npm/@magenta/music@1.23.1/es6/core.js,npm/focus-visible@5,npm/html-midi-player@1.5.0',
  // 題字用の明朝体の指定（index.html の <link rel="stylesheet"> と同じ URL にすること）
  'https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@600&display=swap&text=%E2%85%A0%E2%85%A1%E2%85%A2%E2%85%A3%E2%85%A4%E2%85%A5%E2%85%A6%E3%81%84%E3%81%99%E3%81%AB%E3%82%8B%E3%82%B1%E3%83%83%E3%83%88%E3%83%9B%E3%83%9D%E3%83%A0%E3%83%BB%E3%83%BC%E4%BD%BF%E4%BE%8B%E5%87%A1%E5%8A%A0%E5%A5%8F%E6%96%B9%E6%A5%BD%E7%94%BB%E8%BF%BD%E9%9D%A2',
];
// 書体のファイル本体（fonts.gstatic.com）は、初めて表示したときに保存する
const LIB_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(SHELL_FILES.map(url => new Request(url, { cache: 'reload' })));
    // ライブラリは取れなくてもインストールは続ける（次に開いたときに保存される）
    const lib = await caches.open(LIB_CACHE);
    await Promise.all(LIB_FILES.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { mode: 'cors' }));
        if (res.ok) await lib.put(url, res);
      } catch (e) {}
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => !KEEP.includes(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

// 画面の「更新」ボタンから呼ばれる
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    const path = url.pathname;
    if (req.mode === 'navigate' || path.endsWith('/index.html') || path.endsWith('/')) {
      event.respondWith(networkFirst(req, SHELL_CACHE, './index.html'));
      return;
    }
    if (path.endsWith('/midi/index.json')) {
      event.respondWith(networkFirst(req, MIDI_CACHE));
      return;
    }
    if (/\/midi\/[^/]+\.midi?$/i.test(path)) {
      event.respondWith(staleWhileRevalidate(event, req, MIDI_CACHE));
      return;
    }
    event.respondWith(cacheFirst(req, SHELL_CACHE));
    return;
  }

  if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req, LIB_CACHE));
  }
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); });
  });
}

// まずネット。つながらない・遅いときは保存分
async function networkFirst(req, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req, { ignoreSearch: true })
      || (fallbackUrl && await cache.match(fallbackUrl));
    if (hit) return hit;
    return new Response('オフラインのため読み込めませんでした。', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

// 保存分を優先。なければネットから取って保存
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
  return res;
}

// 保存分ですぐ返し、裏でネットから最新版を取って保存し直す
async function staleWhileRevalidate(event, req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const update = fetch(req).then(res => {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  const res = await update;
  return res || new Response('', { status: 504 });
}
