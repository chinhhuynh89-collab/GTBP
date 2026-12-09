/* Service worker thay thế cho bản cũ tại github.io/GTBP.
   Ứng dụng đã chuyển sang https://giai-toan-phao-binh.web.app/
   - Mọi lần mở ứng dụng sẽ hiện trang thông báo (index.html mới) có nút mở link mới.
   - KHÔNG xóa bộ nhớ đệm của bản cũ ('giai-toan-pb-*'), để người dùng vẫn
     "Dùng tạm bản cũ" được (?ban-cu=1) và trang thông báo đọc được mã KH. */
const NOTICE_CACHE = 'gtbp-thong-bao-v4';
const NOTICE_KEY = new URL('./__thong-bao__', self.location.href).href;
const OLD_PREFIX = 'giai-toan-pb-';

self.addEventListener('install', function (event) {
  event.waitUntil(
    fetch(new Request('./index.html', { cache: 'reload' })).then(function (res) {
      if (!res.ok) throw new Error('notice fetch failed');
      return caches.open(NOTICE_CACHE).then(function (c) { return c.put(NOTICE_KEY, res); });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      /* Chỉ xóa bản thông báo cũ, giữ nguyên bộ nhớ đệm 'giai-toan-pb-*' của ứng dụng cũ. */
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('gtbp-thong-bao-') === 0 && k !== NOTICE_CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
  /* Đang mở bản cũ -> tải lại để hiện thông báo ngay. KHÔNG đặt trong waitUntil:
     lượt tải lại phải chờ service worker kích hoạt xong, chờ lẫn nhau sẽ treo trang. */
  self.clients.matchAll({ type: 'window' }).then(function (clients) {
    clients.forEach(function (client) {
      if (client.url.indexOf('ban-cu=1') !== -1) return;
      client.navigate(client.url).catch(function () {});
    });
  });
});

function oldMatch(request) {
  return caches.keys().then(function (keys) {
    const old = keys.filter(function (k) { return k.indexOf(OLD_PREFIX) === 0; }).sort().reverse();
    return old.reduce(function (p, k) {
      return p.then(function (hit) {
        return hit || caches.open(k).then(function (c) { return c.match(request, { ignoreSearch: true }); });
      });
    }, Promise.resolve(undefined));
  });
}

function noticeResponse() {
  return fetch(new Request('./index.html', { cache: 'no-store' })).then(function (res) {
    if (res.ok) {
      const copy = res.clone();
      caches.open(NOTICE_CACHE).then(function (c) { c.put(NOTICE_KEY, copy); });
      return res;
    }
    throw new Error('bad status');
  }).catch(function () {
    return caches.open(NOTICE_CACHE).then(function (c) { return c.match(NOTICE_KEY); });
  });
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    if (url.searchParams.get('ban-cu') === '1') {
      const indexUrl = new URL('./index.html', self.location.href).href;
      event.respondWith(oldMatch(indexUrl).then(function (hit) { return hit || noticeResponse(); }));
    } else {
      event.respondWith(noticeResponse());
    }
    return;
  }

  /* File phụ (icon, app.obf.js, license.wasm của bản cũ): ưu tiên bộ nhớ đệm cũ. */
  event.respondWith(
    oldMatch(req).then(function (hit) { return hit || fetch(req); })
  );
});
