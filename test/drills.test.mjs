import test from 'node:test'; import assert from 'node:assert/strict';
import { makeRng, MUL_LEVELS, mulProblem, divProblem, nextLevel, pickTimesFact, recordTimes, isMastered, grade1Problem, preschoolProblem, sessionPlan } from '../site/js/logic/drills.js';

const rng = makeRng(42), N = 500, all = f => Array.from({ length: N }, f);
const carry = (a, b) => String(a).split('').some(d => d * b >= 10);
test('곱셈 단계 성질', () => {
  for (const p of all(() => mulProblem('2x1', rng))) { assert.ok(p.a >= 10 && p.a <= 99 && p.b >= 2 && p.b <= 9 && !carry(p.a, p.b)); assert.equal(p.answer, p.a * p.b); }
  for (const p of all(() => mulProblem('2x1c', rng))) assert.ok(p.a <= 99 && carry(p.a, p.b));
  for (const p of all(() => mulProblem('3x1', rng))) assert.ok(p.a >= 100 && p.a <= 999 && !carry(p.a, p.b));
  for (const p of all(() => mulProblem('3x1c', rng))) assert.ok(p.a >= 100 && carry(p.a, p.b));
  for (const p of all(() => mulProblem('2x2', rng))) assert.ok(p.a >= 11 && p.a <= 99 && p.b >= 11 && p.b <= 99);
});
test('나눗셈 단계 성질', () => {
  for (const p of all(() => divProblem('fact', rng))) assert.ok(p.b >= 2 && p.b <= 9 && p.answer.q >= 1 && p.answer.q <= 9 && p.answer.r === 0 && p.a === p.b * p.answer.q);
  for (const p of all(() => divProblem('d2', rng))) assert.ok(p.a >= 10 && p.a <= 99 && p.answer.r === 0 && p.a === p.b * p.answer.q);
  for (const p of all(() => divProblem('d2r', rng))) assert.ok(p.answer.r > 0 && p.answer.r < p.b && p.a === p.b * p.answer.q + p.answer.r);
});
test('단계 올리기', () => {
  assert.equal(nextLevel(MUL_LEVELS, '2x1', [0.95, 0.92]), '2x1c');
  assert.equal(nextLevel(MUL_LEVELS, '2x1', [0.95, 0.85]), '2x1');
  assert.equal(nextLevel(MUL_LEVELS, '2x2', [1, 1]), '2x2');
});
test('구구단: 틀린 문제를 더 자주', () => {
  const stats = { '7x8': { n: 5, wrong: 3, lastOk: false, lastMs: 4000 } };
  const picks = all(() => pickTimesFact(stats, rng)).concat(all(() => pickTimesFact(stats, rng)));
  const c = k => picks.filter(p => p.key === k).length;
  assert.ok(c('7x8') > 3 * Math.max(1, c('2x2')));
});
test('구구단 숙달', () => {
  let s = {}; for (let b = 1; b <= 9; b++) s = recordTimes(s, `7x${b}`, true, 2000);
  assert.equal(isMastered(s, 7), true);
  assert.equal(isMastered(recordTimes(s, '7x3', true, 3500), 7), false);
});
test('1학년·유아 정답', () => {
  for (const k of ['count50','split','make10','add','sub']) for (const p of all(() => grade1Problem(k, rng))) assert.ok(Number.isInteger(p.answer) && p.answer >= 0 && p.answer <= 50);
  const s = grade1Problem('sub', makeRng(1)); assert.ok(s.answer >= 0);
  for (const p of all(() => preschoolProblem('count', rng))) assert.ok(p.answer >= 1 && p.answer <= 10 && p.visual.length === p.answer && p.choices.includes(p.answer));
});
test('한 번에 푸는 문제 수', () => {
  const r = makeRng(7);
  const g3 = sessionPlan('grade3', {}, r);
  assert.equal(g3.length, 15); assert.equal(g3.filter(p => p.kind === 'mul').length, 10); assert.equal(g3.filter(p => p.kind === 'div').length, 5);
  assert.ok(g3.filter(p => p.kind === 'mul').every(p => p.a <= 99 && p.b <= 9));   // 기록 없으면 2x1부터
  const g1 = sessionPlan('grade1', {}, r);
  assert.equal(g1.length, 10); for (const k of ['count50','split','make10','add','sub']) assert.equal(g1.filter(p => p.kind === k).length, 2);
  const pre = sessionPlan('preschool', {}, r);
  assert.deepEqual(['count','moreLess','shape'].map(k => pre.filter(p => p.kind === k).length), [6, 2, 2]);
  assert.ok(sessionPlan('grade3', { mul: { level: '2x2' } }, r).some(p => p.kind === 'mul' && p.b >= 11));
});

import { updateLevels } from '../site/js/logic/drills.js';
test('단계 기록: 올라가면 기록을 새로 시작', () => {
  let d = updateLevels({}, { mul: 0.95 });
  assert.deepEqual(d.mul, { level: '2x1', history: [0.95] });
  d = updateLevels(d, { mul: 0.9, div: 0.5 });
  assert.deepEqual(d.mul, { level: '2x1c', history: [] });
  assert.deepEqual(d.div, { level: 'fact', history: [0.5] });
  assert.deepEqual(updateLevels({}, { calc: 0.8 }).calc, { history: [0.8] });
});
