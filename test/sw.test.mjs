import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// sw.js를 가짜 self·caches·fetch 위에서 돌려 fetch 처리기를 꺼낸다.
function loadSw() {
  const handlers = {}, calls = [];
  const cache = { put: async () => {} };
  const ctx = {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } },
    location: { origin: 'https://x.test' },
    URL,
    caches: { match: async () => undefined, open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: async (req, opts) => { calls.push(opts); return { ok: true, clone() { return this; } }; },
  };
  vm.runInNewContext(readFileSync('site/sw.js', 'utf8'), ctx);
  const get = async url => {
    let p; handlers.fetch({ request: { url, method: 'GET' }, respondWith: x => { p = x; } });
    await p; return calls.at(-1);
  };
  return { get };
}

test('서비스 워커: 앱 파일과 신문을 새로 받을 때 브라우저 HTTP 캐시를 건너뜀 (배포 직후 옛 파일과 새 파일이 섞이지 않게)', async () => {
  const sw = loadSw();
  assert.equal((await sw.get('https://x.test/kids-paper/js/logic/content.js'))?.cache, 'no-cache');
  assert.equal((await sw.get('https://x.test/kids-paper/content/issues/2026-12-07.json'))?.cache, 'no-cache');
});
