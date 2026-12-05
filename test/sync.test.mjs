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
