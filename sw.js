// sop service worker. Key id 2241e7cb053b89f6 (changes with every password change).
var APP = 'sop', KID = '2241e7cb053b89f6', CACHE = APP + '-' + '20261202-190916', MAXOFF = 72 * 3600000;
var META = 'meta/last-online';
var FILES = ["manifest.webmanifest", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "favicon.ico"];
var ROOT = new URL('./', self.location.href).pathname;
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
// only this app's caches are touched (all apps share the origin podli12345.github.io)
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(APP + '-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
function timeout(ms) { return new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); }); }
function offlinePage() {
  return new Response('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:sans-serif;padding:2em;max-width:36em"><h1>Bitte mit Internet öffnen</h1><p>Diese App muss regelmäßig einmal online geöffnet werden, damit geprüft werden kann, ob das Passwort noch gültig ist (offline höchstens 72 Stunden).</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function wipeAll() { return caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(APP + '-') === 0; }).map(function (k) { return caches.delete(k); })); }); }
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf(ROOT) !== 0) return;
  // key-id file: always network, never cached
  if (u.pathname === ROOT + 'keyid.json') {
    e.respondWith(fetch(new Request(u.href, { cache: 'no-store' })).catch(function () { return new Response('', { status: 503 }); }));
    return;
  }
  var isPage = e.request.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname);
  if (!isPage) {
    e.respondWith(fetch(e.request).then(function (r) {
      if (r.ok) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put(e.request, c); }); }
      return r;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
    return;
  }
  // encrypted page: network first (no HTTP cache); cached copy only offline and only within MAXOFF since last online load
  var key = u.pathname === ROOT || u.pathname === ROOT + 'index.html' ? 'index.html' : u.pathname;
  e.respondWith(Promise.race([fetch(new Request(u.origin + u.pathname, { cache: 'no-store' })), timeout(8000)]).then(function (r) {
    if (r.ok) {
      var c = r.clone();
      e.waitUntil(caches.open(CACHE).then(function (ca) { return Promise.all([ca.put(key, c), ca.put(META, new Response(String(Date.now())))]); }));
    }
    return r;
  }).catch(function () {
    return caches.open(CACHE).then(function (ca) {
      return ca.match(META).then(function (m) { return m ? m.text() : '0'; }).then(function (t) {
        if (+t && Date.now() - (+t) < MAXOFF) return ca.match(key).then(function (r) { return r || offlinePage(); });
        return wipeAll().then(offlinePage);
      });
    });
  }));
});
