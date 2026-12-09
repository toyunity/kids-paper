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
