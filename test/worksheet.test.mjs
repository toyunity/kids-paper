import test from 'node:test'; import assert from 'node:assert/strict';
import { makeRng } from '../site/js/logic/drills.js';
import { columnSteps } from '../site/js/ui/figs.js';
import { problemFor, makeSheet, mathAnswerOk, worksheetOf, afterSheet, setWorksheet, G3_LEVELS, G1_LEVELS, TARGET_MS } from '../site/js/logic/worksheet.js';
const rng = makeRng(3), many = lv => Array.from({ length: 500 }, () => problemFor(lv, rng));
const carries = p => columnSteps(p.a, p.b, '+').places.map(x => x.carryOut);
const borrows = p => columnSteps(p.a, p.b, '-').places.map(x => x.borrowOut);

test('3학년 덧셈 단계', () => {
  for (const p of many('add0')) { assert.ok(p.a >= 100 && p.b >= 100 && p.answer <= 999); assert.ok(carries(p).every(c => !c)); }
  for (const p of many('addC1')) assert.deepEqual(carries(p).slice(0, 2), [1, 0]);
  for (const p of many('addC10')) assert.deepEqual(carries(p).slice(0, 2), [0, 1]);
  for (const p of many('addC2')) { assert.deepEqual(carries(p).slice(0, 2), [1, 1]); assert.ok(p.answer <= 999); }
});
test('3학년 뺄셈 단계', () => {
  for (const p of many('sub0')) assert.ok(borrows(p).every(b => !b) && p.answer > 0);
  for (const p of many('subB1')) assert.deepEqual(borrows(p).slice(0, 2), [1, 0]);
  for (const p of many('subB10')) assert.deepEqual(borrows(p).slice(0, 2), [0, 1]);
  for (const p of many('subB2')) assert.deepEqual(borrows(p).slice(0, 2), [1, 1]);
  for (const p of many('subZero')) assert.ok(String(p.a).slice(1).includes('0') && borrows(p).some(Boolean));
});
test('1학년 단계', () => {
  for (const p of many('add9')) assert.ok(p.op === '+' && p.answer <= 9);
  for (const p of many('addC')) assert.ok(p.a <= 9 && p.b <= 9 && p.answer > 10);
  for (const p of many('subB')) assert.ok(p.a >= 11 && p.a <= 18 && p.b <= 9 && p.answer < 10);
  for (const p of many('make10')) assert.ok(p.op === 'make10' && p.a + p.answer === 10);
  for (const p of many('split10')) assert.ok(p.op === 'split' && p.a <= 10 && p.b + p.answer === p.a);
  for (const p of many('twoOne')) assert.ok(p.a >= 10 && p.a <= 99 && p.b <= 9 && (p.op === '+' ? p.a % 10 + p.b < 10 : p.a % 10 >= p.b));
});
test('한 장: 10문제, 그림 줄이기, 큰 수는 그림 없음', () => {
  const ws = worksheetOf({ days: {} }, 'grade3');
  const sheet = makeSheet(ws, rng);
  assert.equal(sheet.length, 10);
  assert.deepEqual(sheet.map(s => s.show), ['full','full','full','full','coins','coins','coins','none','none','none']);
  const big = makeSheet({ ...ws, level: 'muldiv', mul: { level: '2x2' }, div: { level: 'd2r' } }, rng);
  assert.deepEqual(big.map(s => s.op), [...Array(7).fill('×'), ...Array(3).fill('÷')]);
  assert.ok(big.slice(0, 7).every(s => s.show === 'none'));
});
test('정답 확인: 나머지 있는 나눗셈은 둘 다', () => {
  const d = { op: '÷', a: 47, b: 5, answer: { q: 9, r: 2 } };
  assert.equal(mathAnswerOk(d, { q: '9', r: '2' }), true);
  assert.equal(mathAnswerOk(d, { q: '9', r: '' }), false);
  assert.equal(mathAnswerOk({ op: '+', a: 247, b: 135, answer: 382 }, '382'), true);
  assert.equal(mathAnswerOk({ op: '+', a: 247, b: 135, answer: 382 }, '0382'), true);
});
test('예전 연산 기록에서 시작 단계 정하기', () => {
  assert.equal(worksheetOf({ drills: { addsub: { level: 'borrow1' } } }, 'grade3').level, 'subB1');
  const md = worksheetOf({ drills: { stage: 'muldiv', mul: { level: '3x1' }, div: { level: 'd2' } } }, 'grade3');
  assert.deepEqual([md.level, md.mul.level, md.div.level], ['muldiv', '3x1', 'd2']);
  assert.equal(worksheetOf({}, 'grade1').level, 'split10');
  const kept = { level: 'addC1', streak: 2, perDay: 3, history: [], daily: {} };
  assert.equal(worksheetOf({ worksheet: kept }, 'grade3'), kept);
});
test('진급: 3장 연속 통과', () => {
  let ws = worksheetOf({}, 'grade3');
  const pass = { correct: 9, total: 10, ms: TARGET_MS.add0 }, slow = { correct: 10, total: 10, ms: TARGET_MS.add0 + 1 };
  ws = afterSheet(ws, pass, 't1'); ws = afterSheet(ws, pass, 't2');
  ws = afterSheet(ws, slow, 't3'); assert.deepEqual([ws.level, ws.streak], ['add0', 0]);
  for (const t of ['a', 'b', 'c']) ws = afterSheet(ws, pass, t);
  assert.deepEqual([ws.level, ws.streak], ['addC1', 0]);
  assert.equal(ws.history.length, 6);
  let md = { ...ws, level: 'muldiv', mul: { level: '2x2' }, div: { level: 'fact' }, streak: 2 };
  md = afterSheet(md, { correct: 10, total: 10, ms: 1 }, 'x');
  assert.deepEqual([md.mul.level, md.div.level], ['2x2', 'd2']);
});
test('부모가 단계·장수 바꾸기', () => {
  const ws = { level: 'addC1', streak: 2, perDay: 2, history: [{ level: 'addC1' }], daily: {} };
  assert.deepEqual(setWorksheet(ws, { level: 'subB1' }).streak, 0);
  assert.equal(setWorksheet(ws, { level: 'addC1' }).streak, 2);
  assert.equal(setWorksheet(ws, { level: 'subB1' }).history.length, 1);
  assert.equal(setWorksheet(ws, { perDay: 5 }).perDay, 3);
  assert.equal(setWorksheet(ws, { perDay: 0 }).perDay, 1);
  assert.equal(G3_LEVELS.length, 11); assert.equal(G1_LEVELS.length, 8);
});
