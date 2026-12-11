/* ポケット奏楽・旧 Sanbika21 専用 移転用 Service Worker v1.
 * 旧版のキャッシュを参照せず、旧トップページを統合版へ転送する。
 * CacheStorage は同一オリジンの他サイトと共有されるため、削除しない。
 * 統合版の Service Worker、キャッシュ、設定には触れない。
 */
'use strict';
const DESTINATION = 'https://ecclesia-sys-jp.github.io/Hymns/';
const BASE = new URL(self.registration.scope);
const OLD_SCOPE = BASE.pathname === '/Sanbika21/';

self.addEventListener('install', event => {
  if (OLD_SCOPE) event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  if (OLD_SCOPE) event.waitUntil(self.clients.claim());
});

// 旧画面の更新ボタンとの互換性を維持する。
self.addEventListener('message', event => {
  if (OLD_SCOPE && event.data === 'skipWaiting') {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('fetch', event => {
  if (!OLD_SCOPE || event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  const url = new URL(event.request.url);
  if (url.origin !== BASE.origin) return;
  if (url.pathname === BASE.pathname || url.pathname === BASE.pathname + 'index.html') {
    event.respondWith(Response.redirect(DESTINATION, 302));
  }
  // その他のリクエストは通常のネットワーク処理に任せる。
});
