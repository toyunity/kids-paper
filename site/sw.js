// 모두 네트워크 먼저 (열 때마다 새 앱과 새 신문), 인터넷이 없을 때만 캐시.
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
  // 앱 파일도 신문도 네트워크 먼저: 홈 화면 아이콘으로 열 때마다 새 버전. 인터넷이 없을 때만 캐시.
  // ponytail: 시간 제한 없음. 와이파이가 아주 느리면 열리는 것도 느림, 그러면 몇 초 뒤 캐시로 넘기기.
  e.respondWith(get().then(put).catch(() => caches.match(e.request)));
});
