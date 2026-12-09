import test from 'node:test'; import assert from 'node:assert/strict';
import { columnSteps, figHtml } from '../site/js/ui/figs.js';
test('세로셈 자리 계산', () => {
  const add = columnSteps(248, 135, '+');
  assert.equal(add.answer, 383);
  assert.deepEqual(add.places.map(p => [p.place, p.digit, p.carryOut]), [['ones', 3, 1], ['tens', 8, 0], ['hundreds', 3, 0]]);
  assert.deepEqual(columnSteps(785, 467, '+').places.map(p => p.digit), [2, 5, 2, 1]);   // 1252: 천의 자리까지
  const sub = columnSteps(302, 158, '-');
  assert.equal(sub.answer, 144);
  assert.deepEqual(sub.places.map(p => [p.place, p.topAfter, p.digit]), [['ones', 12, 4], ['tens', 9, 4], ['hundreds', 2, 1]]);
  assert.deepEqual(columnSteps(130, 49, '-').places.map(p => p.digit), [1, 8, 0]);      // 081 → 81
});
test('그림 속 수가 내용과 같다', () => {
  const v = figHtml({ fig: 'vertical', a: 248, b: 135, op: '+', frames: ['show', 'ones'] }, 1);
  assert.match(v, /<svg/); assert.match(v, />2</); assert.match(v, />3</);
  const b = figHtml({ fig: 'blocks', a: 248, frames: ['show'] }, 0);
  assert.equal((b.match(/data-block="hundred"/g) ?? []).length, 2);
  assert.equal((b.match(/data-block="ten"/g) ?? []).length, 4);
  assert.equal((b.match(/data-block="one"/g) ?? []).length, 8);
});
test('받아올림·받아내림 모형 수', () => {
  const n = (s, re) => (s.match(re) ?? []).length;
  const kinds = s => ['hundred', 'ten', 'one'].map(k => n(s, new RegExp(`data-block="${k}"`, 'g')));
  const add = { fig: 'blocks', a: 785, b: 467, op: '+', frames: ['show', 'ones', 'carry-ones', 'tens', 'carry-tens', 'hundreds', 'result'] };
  const carry = figHtml(add, 2);
  assert.deepEqual(kinds(carry), [11, 15, 12]);                       // 일 12개를 묶는 중, 십 위에 노란 막대 1개
  assert.equal(n(carry, /data-block="ten" class="new/g), 1);
  assert.deepEqual(kinds(figHtml(add, 6)), [12, 5, 2]);                 // 1252: 백 12, 십 5, 일 2
  const sub = { fig: 'blocks', a: 302, b: 158, op: '-' };
  const both = figHtml({ ...sub, frames: ['show', 'borrow-hundreds', 'borrow-tens'] }, 2);
  assert.deepEqual(kinds(both), [2, 9, 12]);
  assert.equal(n(both, /data-block="one" class="new/g), 10);
  // 십이 0이면 borrow-tens 한 frame에서 백 1개 → 십 10개 → 십 1개 → 일 10개를 같이 푼다(세로셈과 같게)
  const through = figHtml({ ...sub, frames: ['show', 'borrow-tens'] }, 1);
  assert.deepEqual(kinds(through), [2, 9, 12]);
  assert.equal(n(through, /data-block="one" class="new/g), 10);
  assert.equal(n(through, /class="ghost/g), 2);                         // 빌려 준 백 1개, 십 1개
  assert.doesNotThrow(() => figHtml({ fig: 'blocks', a: 248 }, NaN));
});
