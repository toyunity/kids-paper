import test from 'node:test'; import assert from 'node:assert/strict';
import { enqueue, flush } from '../site/js/logic/queue.js';

const it = (path, kid = '하늘') => ({ kid, path, mime:'application/json', source:'day' });
test('같은 파일은 하나만 대기', () => {
  const q = enqueue(enqueue(enqueue([], it('2027-01-11/day.json')), it('state.json')), it('2027-01-11/day.json'));
  assert.deepEqual(q.map(i => i.path), ['2027-01-11/day.json', 'state.json']);
});
test('실패하면 남기고 멈춤', async () => {
  const q = [it('a'), it('b'), it('c')];
  const r = await flush(q, async i => { if (i.path === 'b') throw new Error('offline'); return { ok: true }; });
  assert.equal(r.sent, 1); assert.deepEqual(r.queue.map(i => i.path), ['b', 'c']); assert.equal(r.stopped, 'offline');
});
test('가족 코드가 틀리면 멈춤', async () => {
  const r = await flush([it('a'), it('b')], async () => ({ ok: false, error: 'bad-code' }));
  assert.equal(r.stopped, 'bad-code'); assert.equal(r.queue.length, 2);
});
test('영구 오류는 버리고 계속', async () => {
  const r = await flush([it('a'), it('b')], async i => i.path === 'a' ? { ok: false, error: 'too-big' } : { ok: true });
  assert.equal(r.sent, 1); assert.equal(r.queue.length, 0); assert.equal(r.dropped[0].path, 'a');
});
test('서버 오류도 남기고 멈춤', async () => {
  const r = await flush([it('a'), it('b')], async () => ({ ok: false, error: 'server' }));
  assert.equal(r.stopped, 'offline'); assert.equal(r.queue.length, 2); assert.equal(r.sent, 0);
});

import { settle, stateItem, dayItem, mediaItem, toRequest } from '../site/js/logic/queue.js';
import { createRequire } from 'node:module';
import { mediaName } from '../site/js/logic/paper.js';
const { validateRequest } = createRequire(import.meta.url)('../relay/validate.js');

test('올리는 동안 다시 넣은 항목은 남김 (seq)', () => {
  const old = dayItem('하늘', '2027-01-11'), other = stateItem('하늘');
  const latest = enqueue(enqueue([old, other], dayItem('하늘', '2027-01-11')), mediaItem('하늘', '2027-01-11', 'trace-a0.jpg', 'image/jpeg', 'k'));
  const left = settle(latest, new Set([old.seq, other.seq]));
  assert.deepEqual(left.map(i => i.path), ['2027-01-11/day.json', '2027-01-11/trace-a0.jpg']);
  assert.notEqual(left[0].seq, old.seq);
});

test('앱이 만드는 이름은 모두 중계가 받아 줌', () => {
  const family = { id: '우리집', relayUrl: 'https://x', code: 'abcdefghijklmnop' };
  const names = [mediaName('draw', 1, 2, 'image/jpeg'), mediaName('voice', 2, 1, 'audio/mp4'), mediaName('read', null, null, 'audio/webm;codecs=opus'),
    mediaName('draw', 0, null, 'image/jpeg', 'trace'), mediaName('draw', 0, null, 'image/png', 'reading'), 'reading-cover.jpg', mediaName('voice', 0, null, 'audio/webm', 'reading')];
  const items = [stateItem('하늘'), dayItem('하늘', '2027-01-11'), ...names.map(n => mediaItem('하늘', '2027-01-11', n, 'image/jpeg', 'k'))];
  for (const i of items) assert.equal(validateRequest(toRequest(i, family, 'utf8', '{}'), { 우리집: family.code }), null, i.path);
});
