import test from 'node:test'; import assert from 'node:assert/strict';
import { parseRoute } from '../site/js/router.js';
test('parseRoute', () => {
  assert.deepEqual(parseRoute(''), { name: 'home', params: {} });
  assert.deepEqual(parseRoute('#/paper/2027-01-11'), { name: 'paper', params: { date: '2027-01-11' } });
  assert.deepEqual(parseRoute('#/drill/times'), { name: 'drill', params: { kind: 'times' } });
  assert.deepEqual(parseRoute('#/review/2027-01-16'), { name: 'review', params: { date: '2027-01-16' } });
  assert.deepEqual(parseRoute('#/study/2026-12-08'), { name: 'study', params: { date: '2026-12-08' } });
  assert.deepEqual(parseRoute('#/worksheet/2026-12-22'), { name: 'worksheet', params: { date: '2026-12-22' } });
  assert.deepEqual(parseRoute('#/lesson/2026-12-10'), { name: 'lesson', params: { date: '2026-12-10' } });
  assert.deepEqual(parseRoute('#/book/l-sejong'), { name: 'book', params: { id: 'l-sejong' } });
  assert.deepEqual(parseRoute('#/setup?relay=https%3A%2F%2Fx&family=%EC%9A%B0&code=abc'),
    { name: 'setup', params: { relay: 'https://x', family: '우', code: 'abc' } });
  assert.deepEqual(parseRoute('#/nope'), { name: 'home', params: {} });
  assert.deepEqual(parseRoute('#/reading'), { name: 'home', params: {} });     // 책 읽기·리코더 화면은 없앰
  assert.deepEqual(parseRoute('#/recorder'), { name: 'home', params: {} });
  assert.deepEqual(parseRoute('#/paper/2027-01-11?only=trace'), { name: 'paper', params: { date: '2027-01-11', only: 'trace' } });
});

test('지난 신문·문제 화면', () => assert.deepEqual(parseRoute('#/past'), { name: 'past', params: {} }));
