// IndexedDB 'kids-paper' / 저장소 'kv' 하나. 앱 상태는 키 'state', 그림·녹음은 키 'media/<아이>/<날짜>/<이름>'.
import { emptyState } from './logic/state.js';

let dbp;
function db() {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('kids-paper', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction('kv', mode);
    const req = fn(t.objectStore('kv'));
    t.oncomplete = () => res(req.result);
    t.onerror = t.onabort = () => rej(t.error);
  }));
}

export const kvGet = key => tx('readonly', s => s.get(key));
export const kvSet = (key, value) => tx('readwrite', s => s.put(value, key));
export const kvDel = key => tx('readwrite', s => s.delete(key));

export async function loadState() {
  navigator.storage?.persist?.();          // 브라우저가 공간이 부족할 때 지우지 않게 요청
  return (await kvGet('state')) ?? emptyState();
}

export async function saveState(state) {
  try {
    await kvSet('state', state);
    banner(false);
    return true;
  } catch {
    banner(true);
    return false;
  }
}

export const mediaKey = (kid, date, name) => `media/${kid}/${date}/${name}`;
export async function putMedia(kid, date, name, blob) {
  const key = mediaKey(kid, date, name);
  await kvSet(key, blob);
  return key;
}
export const getMedia = key => kvGet(key);

function banner(show) {
  let b = document.getElementById('save-error');
  if (!show) return b?.remove();
  if (b) return;
  b = document.createElement('div');
  b.id = 'save-error';
  b.className = 'save-error';
  b.textContent = '저장 공간 문제 — 부모님께 알려 주세요';
  document.body.prepend(b);
}
