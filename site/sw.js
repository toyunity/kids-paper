// 앱 껍데기는 캐시 먼저, content/는 네트워크 먼저 (새 신문이 바로 보이게).
const CACHE = 'shell-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache: 브라우저 HTTP 캐시(Pages는 10분)에 남은 옛 파일을 받아 새 파일과 섞어 두지 않게 서버에 꼭 확인한다.
  const get = () => fetch(e.request, { cache: 'no-cache' });
  const put = res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; };
  if (url.pathname.includes('/content/')) {
    e.respondWith(get().then(put).catch(() => caches.match(e.request)));
  } else {
    e.respondWith(caches.match(e.request).then(hit => {
      const net = get().then(put);
      return hit || net;   // 캐시를 먼저 보여 주고 뒤에서 새로 받아 둔다
    }));
  }
});
