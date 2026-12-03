/* 静态演示版 Service Worker：仅占位，不做缓存，避免与作品集站点缓存冲突 */
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
