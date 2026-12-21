// 드라이브로 올리기. 상태는 main.js가 갖고(initSync), 동기화는 보내는 순간의 최신 상태를 읽는다.
// 끝나면 최신 상태에서 이번에 보낸 항목만 빼므로, 올리는 동안 아이가 한 일은 사라지지 않는다.
import { enqueue, flush, settle, stateItem, dayItem, mediaItem, toRequest } from './logic/queue.js';
import { exportBackup, restoreKid } from './logic/backup.js';
import { getMedia } from './store.js';

let app = null;   // { get(): state, save(state): Promise<boolean>, timeoutMs? }
export const initSync = a => { app = a; };

export const enqueueState = (state, kid) => ({ ...state, queue: enqueue(state.queue, stateItem(kid)) });
export const enqueueDay = (state, kid, date) => ({ ...state, queue: enqueue(state.queue, dayItem(kid, date)) });
export const enqueueMedia = (state, kid, date, name, mime, key) => ({ ...state, queue: enqueue(state.queue, mediaItem(kid, date, name, mime, key)) });

const base64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1));
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

function dayJson(state, kid, date) {
  const rec = state.records[kid];
  return JSON.stringify({
    kid, date, day: rec?.days[date] ?? null,
    stamps: (rec?.stamps ?? []).filter(s => s.date === date),
    reading: (rec?.reading ?? []).filter(r => r.date === date),
    drills: rec?.drills ?? {},
    worksheet: rec?.worksheet ?? null,   // 학습지 단계·기록
  });
}

async function post(relayUrl, req) {
  // 헤더 없이: text/plain이라 사전 요청이 없음. 응답이 멈추면 끊어서 다음 올리기가 막히지 않게 한다(큰 녹음도 넉넉히 3분).
  const res = await fetch(relayUrl, { method: 'POST', body: JSON.stringify(req), signal: AbortSignal.timeout(app?.timeoutMs ?? 180000) });
  if (!res.ok) throw new Error(`relay ${res.status}`);
  return res.json();
}

export function makeSend(state) {
  return async item => {
    const st = app?.get() ?? state, family = st.family;
    if (item.source === 'state') {
      // 이 기기가 아직 드라이브의 state.json을 본 적이 없으면(새 기기·지운 기기) 먼저 확인한다.
      // 있으면 덮어쓰지 않고 부모에게 [드라이브에서 복원]을 먼저 하라고 알린다.
      if (!(st.driveSeen ?? []).includes(item.kid)) {
        const got = await post(family.relayUrl, { action: 'get', code: family.code, family: family.id, kid: item.kid, path: 'state.json' });
        if (got.ok) return { ok: false, error: 'restore-first' };
        if (got.error !== 'not-found') return got;   // 코드 틀림·서버 오류: 모르면 올리지 않는다
      }
      return post(family.relayUrl, toRequest(item, family, 'utf8', exportBackup(st)));
    }
    if (item.source === 'day') return post(family.relayUrl, toRequest(item, family, 'utf8', dayJson(st, item.kid, item.ref)));
    const blob = await getMedia(item.ref);
    if (!blob) return { ok: false, error: 'bad-request' };   // 파일이 없으면 이 항목만 버린다
    return post(family.relayUrl, toRequest(item, family, 'base64', await base64(blob)));
  };
}

let running = null;
// 한 번에 하나만 돈다. finally로 비우면 빈 목록일 때 바로 끝나서 running이 끝난 Promise로 남으므로 .finally로 비운다.
export function flushNow(state) {
  running ??= run(state).finally(() => { running = null; });
  return running;
}

async function run(state) {
  const st = app?.get() ?? state;
  if (!st.family?.relayUrl || !st.queue.length || globalThis.navigator?.onLine === false) return st;
  const r = await flush(st.queue, makeSend(st));
  const left = new Set(r.queue.map(i => i.seq));
  const done = new Set(st.queue.filter(i => !left.has(i.seq)).map(i => i.seq));
  const latest = app?.get() ?? st;
  const dropped = new Set(r.dropped.map(d => d.seq));
  const restore = [...new Set(r.dropped.filter(d => d.error === 'restore-first').map(d => d.kid))];
  const seen = st.queue.filter(i => i.source === 'state' && done.has(i.seq) && !dropped.has(i.seq)).map(i => i.kid);
  const others = r.dropped.filter(d => d.error !== 'restore-first');
  const error = r.stopped === 'bad-code' ? '가족 코드가 맞지 않아요'
    : restore.length ? `드라이브에 ${restore.join(', ')}의 예전 기록이 있어요. 부모 화면 → 기기에서 [드라이브에서 복원]을 먼저 해 주세요.`
    : others.length ? `올리지 못하고 뺀 파일: ${others.map(d => d.path).join(', ')}` : null;
  const status = r.stopped ?? (restore.length ? 'restore-first' : 'ok');
  const next = { ...latest, queue: settle(latest.queue, done), driveSeen: [...new Set([...(latest.driveSeen ?? []), ...seen])],
    sync: { status, error: error ?? (r.stopped ? latest.sync?.error ?? null : null), at: new Date().toISOString() } };
  if (app) await app.save(next);
  globalThis.dispatchEvent?.(new Event('synced'));
  return next;
}

// 드라이브의 그 아이 state.json에서 그 아이의 설정과 기록만 되살린다(이 기기의 다른 아이는 그대로)
export async function restoreFromDrive(state, kid) {
  const { family } = state;
  const res = await post(family.relayUrl, { action: 'get', code: family.code, family: family.id, kid, path: 'state.json' });
  if (!res.ok) return { ok: false, error: res.error };
  return restoreKid(res.data, state, kid);
}
