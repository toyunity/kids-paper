import test from 'node:test'; import assert from 'node:assert/strict';
import { answerFields, hintNote } from '../site/js/ui/mathitem.js';
test('나눗셈 답 칸 길이는 몫·나머지 자릿수 (47÷5=9…2)', () => {
  assert.deepEqual(answerFields({ op: '÷', a: 47, b: 5, answer: { q: 9, r: 2 } }).map(f => f.len), [1, 1]);
  assert.deepEqual(answerFields({ op: '÷', a: 84, b: 4, answer: { q: 21, r: 0 } }).map(f => f.len), [2]);
});
test('동전을 그릴 수 없는 문제의 힌트는 동전 말을 하지 않는다', () => {
  assert.match(hintNote({ op: '+', a: 247, b: 135, answer: 382 }, 'hint'), /동전/);
  assert.doesNotMatch(hintNote({ op: '×', a: 47, b: 36, answer: 1692 }, 'hint'), /동전/);
  assert.equal(hintNote({ op: '+', a: 1, b: 1, answer: 2 }, 'solve'), '');
});
