import test from 'node:test'; import assert from 'node:assert/strict';
import { gradeSheet, fixMode, stripState } from '../site/js/logic/sheet.js';
test('채점', () => {
  const r = gradeSheet([1, 2, 3], [1, 5, 3], (it, v) => it === v);
  assert.deepEqual(r, { marks: [true, false, true], correct: 2, total: 3, wrong: [1] });
});
test('고치기: 한 번 틀리면 힌트, 두 번째부터 정답 보여 주기', () => {
  assert.equal(fixMode(1), 'hint'); assert.equal(fixMode(2), 'reveal'); assert.equal(fixMode(5), 'reveal');
});
test('번호 띠', () => {
  assert.deepEqual(stripState(4, ['1', null, '3', null], 1), ['done', 'now', 'done', 'todo']);
});
