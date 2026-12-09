import test from 'node:test'; import assert from 'node:assert/strict';
import { parseFrame, wordOptions, knownOk, shownOperands } from '../site/js/ui/items.js';
import { makeRng } from '../site/js/logic/drills.js';
test('빈칸 풀이 읽기', () => {
  assert.deepEqual(parseFrame('어제 {238}번, 답은 {413}번입니다.'), [{ text: '어제 ' }, { blank: 238 }, { text: '번, 답은 ' }, { blank: 413 }, { text: '번입니다.' }]);
});
test('서술형 보기', () => {
  const item = { ask: '모두 몇 번', decoys: ['어제 238번', '오늘 175번'], unit: '번', unitDecoys: ['개', '명'] };
  const o = wordOptions(item, makeRng(1));
  assert.deepEqual([...o.asks].sort(), ['모두 몇 번', '어제 238번', '오늘 175번'].sort());
  assert.deepEqual([...o.units].sort(), ['개', '명', '번'].sort());
  assert.deepEqual(o.ops, ['+', '-', '×', '÷']);
});
test('아는 수 누른 차례: 더하기·곱하기는 상관없고, 빼기·나누기는 큰 수 먼저', () => {
  assert.equal(knownOk([132, 254], [132, 254], '+'), true);
  assert.equal(knownOk([254, 132], [132, 254], '+'), true);
  assert.equal(knownOk([6, 4], [4, 6], '×'), true);
  assert.equal(knownOk([132, 132], [132, 254], '+'), false);
  assert.equal(knownOk([158, 302], [302, 158], '-'), false);
  assert.equal(knownOk([302, 158], [302, 158], '-'), true);
  assert.equal(knownOk([3, 12], [12, 3], '÷'), false);
  assert.equal(knownOk([5, 5], [5, 5], '+'), true);
});
test('식에 보여 줄 두 수: 어림 서술형은 어림한 수(check), 아니면 아는 수(known)', () => {
  assert.deepEqual(shownOperands({ known: [412, 279], check: '400 + 300', round: 100 }), [400, 300]);
  assert.deepEqual(shownOperands({ known: [628, 413], check: '600 - 400', round: 100 }), [600, 400]);
  assert.deepEqual(shownOperands({ known: [432, 186], check: '432 - 186' }), [432, 186]);
});
