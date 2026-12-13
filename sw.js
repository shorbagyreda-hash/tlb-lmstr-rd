/* Service worker — طلاب المستر رضا (app shell يعمل دون اتصال)
   - يخزّن صفحة التطبيق وسكربتات Firebase في أول تحميل أونلاين،
     وبعدها التطبيق يفتح حتى من غير نت.
   - عند نشر نسخة جديدة من sw.js (برقم CACHE جديد)، الـ worker الجديد
     يثبّت نفسه، يخزّن النسخة الجديدة، ويمسح الكاش القديم — فالتحديثات
     توصل للمستخدم من غير ما يعلق على نسخة قديمة.
   - لو التثبيت تم دون اتصال وفشل تحميل الملفات، الـ worker القديم
     يفضل شغال بالكاش القديم بدل ما يتكسر التطبيق. */
var CACHE = 'tlb-v10';
var APP_SHELL = ['./', 'index.html'];
var FIREBASE_CDN = [
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js'
];
var PRECACHE = APP_SHELL.concat(FIREBASE_CDN);

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* دون اتصال أثناء التثبيت: يبقى الـ worker القديم */ })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function scopePath() {
  try { return new URL(self.registration.scope).pathname; } catch (e) { return '/'; }
}
function isAppShell(url) {
  if (url.origin !== self.location.origin) return false;
  var scope = scopePath();
  var p = url.pathname;
  var base = scope.replace(/\/$/, '');
  return p === scope || p === base || p === scope + 'index.html' || p === base + '/index.html';
}
function isFirebaseCDN(url) { return FIREBASE_CDN.indexOf(url.href) !== -1; }

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url;
  try { url = new URL(e.request.url); } catch (err) { return; }

  if (isAppShell(url) || isFirebaseCDN(url)) {
    // واجهة التطبيق وسكربتات Firebase: من الكاش أولًا (تعمل دون نت)
    e.respondWith(
      caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(e.request).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
          }
          return res;
        });
      })
    );
    return;
  }

  // أي شيء آخر: الشبكة أولًا، والكاش بديل عند انقطاع النت
  e.respondWith(
    fetch(e.request).then(function (res) { return res; }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (e.request.mode === 'navigate') return caches.match('./', { ignoreSearch: true });
        throw new Error('offline');
      });
    })
  );
});
