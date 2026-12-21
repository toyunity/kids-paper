import test from 'node:test'; import assert from 'node:assert/strict';
import { coinBoard, coinable } from '../site/js/ui/coins.js';
const rowOf = (html, row) => html.split(`data-row="${row}"`)[1]?.split('</tr>')[0] ?? '';
const n = (s, v, place) => (place ? s.split(`data-place="${place}"`)[1].split('</td>')[0] : s).split(`data-coin="${v}"`).length - 1;

test('덧셈 247+135: 두 수와 모으면 줄의 동전 수', () => {
  const html = coinBoard({ op: '+', a: 247, b: 135, answer: 382 }, 'full');
  assert.deepEqual([n(rowOf(html, 'a'), 100), n(rowOf(html, 'a'), 10), n(rowOf(html, 'a'), 1)], [2, 4, 7]);
  assert.deepEqual([n(rowOf(html, 'b'), 100), n(rowOf(html, 'b'), 10), n(rowOf(html, 'b'), 1)], [1, 3, 5]);
  const sum = rowOf(html, 'sum');
  assert.equal(n(sum, 1, 'o'), 12); assert.equal(n(sum, 10, 't'), 8); assert.equal(n(sum, 100, 'h'), 3);
  assert.match(sum, /class="loop"/); assert.match(sum, /10개 → 10원 1개/);
});
test('coins는 두 수만, 모으면 줄 없음', () => {
  assert.equal(rowOf(coinBoard({ op: '+', a: 247, b: 135, answer: 382 }, 'coins'), 'sum'), '');
});
test('뺄셈 302−158: 바꾸면 줄은 topAfter만큼, 덜어 낼 동전은 bottom만큼', () => {
  const swap = rowOf(coinBoard({ op: '-', a: 302, b: 158, answer: 144 }, 'full'), 'swap');
  assert.equal(n(swap, 1, 'o'), 12); assert.equal(n(swap, 10, 't'), 9); assert.equal(n(swap, 100, 'h'), 2);
  assert.equal(swap.split('class="out"').length - 1, 3);   // 자리마다 덜어 내기 묶음 하나
});
test('1학년 문제는 십·일 두 칸', () => {
  const html = coinBoard({ op: '+', a: 9, b: 4, answer: 13 }, 'full');
  assert.equal(html.includes('data-place="h"'), false);
});
test('동전으로 그리기 어려운 문제', () => {
  assert.equal(coinable({ op: '×', a: 47, b: 36, answer: 1692 }), false);
  assert.equal(coinable({ op: '×', a: 856, b: 7, answer: 5992 }), false);
  assert.equal(coinable({ op: '+', a: 785, b: 467, answer: 1252 }), false);
  assert.equal(coinable({ op: '×', a: 23, b: 3, answer: 69 }), true);
  assert.equal(coinable({ op: '÷', a: 84, b: 4, answer: { q: 21, r: 0 } }), true);
});
test('가르기·10 만들기는 일의 자리 한 칸, 1학년 판은 크게', () => {
  const html = coinBoard({ op: 'split', a: 7, b: 3, answer: 4 }, 'full');
  assert.equal(html.includes('data-place="t"'), false);
  assert.match(coinBoard({ op: '+', a: 9, b: 4, answer: 13 }, 'full'), /class="coin-board big"/);
  assert.doesNotMatch(coinBoard({ op: '+', a: 247, b: 135, answer: 382 }, 'full'), /coin-board big/);
});
test('3학년 곱셈·나눗셈 판은 크게 하지 않는다 (나눗셈 판이 화면을 넘지 않게)', () => {
  assert.doesNotMatch(coinBoard({ op: '÷', a: 42, b: 7, answer: { q: 6, r: 0 } }, 'full'), /coin-board big/);
  assert.doesNotMatch(coinBoard({ op: '×', a: 23, b: 3, answer: 69 }, 'full'), /coin-board big/);
});
