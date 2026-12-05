import test from 'node:test'; import assert from 'node:assert/strict';
import { initSync, flushNow, enqueueDay } from '../site/js/sync.js';

const fresh = () => ({ family: { id: '우리집', relayUrl: 'https://relay.test/', code: 'abcdefghijklmnop' }, kids: [], queue: [],
  records: { 하늘: { days: {}, stamps: [], reading: [], drills: {} } } });

test('빈 목록 뒤의 flushNow도 최신 목록을 보냄', async () => {
  let state = fresh(); const sent = [];
  initSync({ get: () => state, save: async s => { state = s; return true; } });
  globalThis.fetch = async (url, opt) => { sent.push(JSON.parse(opt.body).path); return { ok: true, json: async () => ({ ok: true }) }; };
  await flushNow();
  state = enqueueDay(state, '하늘', '2027-01-11');
  await flushNow();
  assert.deepEqual(sent, ['2027-01-11/day.json']);
  assert.equal(state.queue.length, 0);
});

test('올리는 동안 들어온 기록은 남음', async () => {
  let state = enqueueDay(fresh(), '하늘', '2027-01-11');
  initSync({ get: () => state, save: async s => { state = s; return true; } });
  globalThis.fetch = async () => {
    state = enqueueDay(enqueueDay(state, '하늘', '2027-01-12'), '하늘', '2027-01-11');   // 아이가 그사이에 할 일을 더 함
    return { ok: true, json: async () => ({ ok: true }) };
  };
  await flushNow();
  assert.deepEqual(state.queue.map(i => i.path), ['2027-01-11/day.json', '2027-01-12/day.json']);
});

import { enqueueState } from '../site/js/sync.js';
const relay = (onGet) => { const calls = [];
  globalThis.fetch = async (url, opt) => { const q = JSON.parse(opt.body); calls.push(`${q.action} ${q.path}`);
    const res = q.action === 'get' ? onGet(q) : { ok: true }; return { ok: true, json: async () => res }; };
  return calls; };

test('드라이브에 이 아이 기록이 있으면 state.json을 덮어쓰지 않음 (새 기기)', async () => {
  let state = enqueueDay(enqueueState(fresh(), '하늘'), '하늘', '2027-01-11');
  initSync({ get: () => state, save: async s => { state = s; return true; } });
  const calls = relay(() => ({ ok: true, encoding: 'utf8', data: '{}' }));
  await flushNow();
  assert.deepEqual(calls, ['get state.json', 'put 2027-01-11/day.json']);
  assert.equal(state.sync.status, 'restore-first'); assert.match(state.sync.error, /드라이브에서 복원/);
  assert.equal(state.queue.length, 0); assert.ok(!(state.driveSeen ?? []).includes('하늘'));
});

test('드라이브에 없으면 확인 뒤 올리고, 다음부터는 바로 올림', async () => {
  let state = enqueueState(fresh(), '하늘');
  initSync({ get: () => state, save: async s => { state = s; return true; } });
  const calls = relay(() => ({ ok: false, error: 'not-found' }));
  await flushNow();
  state = enqueueState(state, '하늘');
  await flushNow();
  assert.deepEqual(calls, ['get state.json', 'put state.json', 'put state.json']);
  assert.deepEqual(state.driveSeen, ['하늘']); assert.equal(state.sync.status, 'ok');
});

test('확인이 안 되면(서버 오류) 올리지 않고 남김', async () => {
  let state = enqueueState(fresh(), '하늘');
  initSync({ get: () => state, save: async s => { state = s; return true; } });
  const calls = relay(() => ({ ok: false, error: 'server' }));
  await flushNow();
  assert.deepEqual(calls, ['get state.json']); assert.equal(state.queue.length, 1);
});

test('응답이 멈추면 시간 제한 뒤 풀려서 다음 올리기가 돈다', async () => {
  let state = enqueueDay(fresh(), '하늘', '2027-01-11');
  initSync({ get: () => state, save: async s => { state = s; return true; }, timeoutMs: 30 });
  globalThis.fetch = (url, opt) => new Promise((_, rej) => opt.signal?.addEventListener('abort', () => rej(opt.signal.reason)));
  const keep = setInterval(() => {}, 1000);   // node에서 AbortSignal.timeout 타이머는 루프를 붙잡지 않음
  await flushNow();
  clearInterval(keep);
  assert.equal(state.sync.status, 'offline'); assert.equal(state.queue.length, 1);
  relay(() => ({ ok: false, error: 'not-found' }));
  await flushNow();
  assert.equal(state.queue.length, 0);
});
