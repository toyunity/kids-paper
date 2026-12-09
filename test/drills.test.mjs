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
  const g3 = sessionPlan('grade3', { stage: 'muldiv' }, r);
  assert.equal(g3.length, 15); assert.equal(g3.filter(p => p.kind === 'mul').length, 10); assert.equal(g3.filter(p => p.kind === 'div').length, 5);
  assert.ok(g3.filter(p => p.kind === 'mul').every(p => p.a <= 99 && p.b <= 9));   // 기록 없으면 2x1부터
  const g1 = sessionPlan('grade1', {}, r);
  assert.equal(g1.length, 10); for (const k of ['count50','split','make10','add','sub']) assert.equal(g1.filter(p => p.kind === k).length, 2);
  const pre = sessionPlan('preschool', {}, r);
  assert.deepEqual(['count','moreLess','shape'].map(k => pre.filter(p => p.kind === k).length), [6, 2, 2]);
  assert.ok(sessionPlan('grade3', { stage: 'muldiv', mul: { level: '2x2' } }, r).some(p => p.kind === 'mul' && p.b >= 11));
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

import { ADDSUB_LEVELS, carryCount, borrowCount, addsubProblem, drillStage } from '../site/js/logic/drills.js';

test('받아올림·받아내림 세기', () => {
  assert.equal(carryCount(158, 275), 2); assert.equal(carryCount(123, 456), 0); assert.equal(carryCount(785, 467), 3);
  assert.equal(borrowCount(130, 49), 2); assert.equal(borrowCount(302, 158), 2);
  assert.equal(borrowCount(456, 123), 0); assert.equal(borrowCount(452, 128), 1);
});
test('덧셈·뺄셈 단계 성질', () => {
  const dig = (n, k) => Math.floor(n / 10 ** k) % 10, three = n => n >= 100 && n <= 999;
  for (const p of all(() => addsubProblem('carry1', rng))) assert.ok(p.kind === 'addsub' && p.op === '+' && three(p.a) && three(p.b) && carryCount(p.a, p.b) === 1 && p.answer === p.a + p.b && p.answer <= 999);
  for (const p of all(() => addsubProblem('carry2', rng))) assert.ok(p.op === '+' && three(p.a) && three(p.b) && carryCount(p.a, p.b) >= 2 && p.answer === p.a + p.b);
  const subs = lv => all(() => addsubProblem(lv, rng));
  for (const lv of ['borrow1', 'borrow2', 'zero']) for (const p of subs(lv)) assert.ok(p.op === '-' && p.level === lv && three(p.a) && p.b >= 10 && p.b < p.a && p.answer === p.a - p.b);
  for (const p of subs('borrow1')) assert.ok(borrowCount(p.a, p.b) === 1 && dig(p.a, 0) && dig(p.a, 1));
  for (const p of subs('borrow2')) assert.ok(borrowCount(p.a, p.b) === 2 && dig(p.a, 0) && dig(p.a, 1));
  for (const p of subs('zero')) assert.ok(borrowCount(p.a, p.b) >= 1 && (!dig(p.a, 0) || !dig(p.a, 1)));   // 130 − 49, 302 − 158
  const bs = subs('borrow1').map(p => p.b);
  assert.ok(bs.some(b => b < 100) && bs.some(b => b >= 100));   // 세 자리 − 두 자리도 나온다
  assert.ok(all(() => addsubProblem('carry2', rng)).some(p => p.answer >= 1000));   // 네 자리 답도 나온다
});
test('3학년 연산: 덧셈·뺄셈 10문제부터', () => {
  const r = makeRng(7);
  const g3 = sessionPlan('grade3', {}, r);
  assert.equal(g3.length, 10); assert.ok(g3.every(p => p.kind === 'addsub' && p.level === 'carry1'));
  assert.ok(sessionPlan('grade3', { mul: { level: '2x2' } }, r).every(p => p.kind === 'addsub'));   // 예전 곱셈 기록이 있어도 (Review Focus 1)
  const mix = sessionPlan('grade3', { addsub: { level: 'mix', history: [] } }, r);
  assert.deepEqual(ADDSUB_LEVELS.slice(0, 5).map(lv => mix.filter(p => p.level === lv).length), [2, 2, 2, 2, 2]);
  const md = sessionPlan('grade3', { stage: 'muldiv', mul: { level: '2x2' } }, r);
  assert.equal(md.length, 15); assert.ok(md.some(p => p.kind === 'mul' && p.b >= 11));
});
test('곱셈·나눗셈으로 넘어가기: 섞기 통과와 구구단 별 8개', () => {
  let stars = {}; for (let a = 2; a <= 9; a++) for (let b = 1; b <= 9; b++) stars = recordTimes(stars, `${a}x${b}`, true, 2000);
  assert.equal(drillStage({}), 'addsub');
  assert.equal(drillStage({ times: { stats: stars } }), 'addsub');
  assert.equal(drillStage({ addsub: { level: 'mix', passed: true } }), 'addsub');   // 별이 모자라면 섞기를 계속
  assert.equal(drillStage({ addsub: { level: 'mix', passed: true }, times: { stats: stars } }), 'muldiv');
  assert.equal(drillStage({ stage: 'muldiv' }), 'muldiv');   // 부모가 고른 경우 (Task 3)
});
test('섞기 통과는 남는다 (Review Focus 3)', () => {
  let d = updateLevels({ addsub: { level: 'mix', history: [0.9] } }, { addsub: 1 });
  assert.deepEqual(d.addsub, { level: 'mix', history: [0.9, 1], passed: true });
  d = updateLevels(d, { addsub: 0.3 });
  assert.equal(d.addsub.passed, true);
  assert.deepEqual(updateLevels({ addsub: { level: 'carry1', history: [1] } }, { addsub: 0.9 }).addsub, { level: 'carry2', history: [] });
});

import { drillChoice, setDrillStage } from '../site/js/logic/drills.js';
test('부모가 연산 단계를 바꿈 (Review Focus 2)', () => {
  const d0 = { addsub: { level: 'borrow1', history: [0.95] }, mul: { level: '2x1c', history: [] } };
  assert.equal(setDrillStage(d0, 'borrow1'), d0);   // 그대로 저장하면 기록을 지우지 않음
  assert.deepEqual(setDrillStage(d0, 'zero').addsub, { level: 'zero', history: [] });
  const m = setDrillStage(d0, 'muldiv');
  assert.equal(drillStage(m), 'muldiv'); assert.equal(drillChoice(m), 'muldiv'); assert.deepEqual(m.mul, d0.mul);
  const back = setDrillStage(m, 'carry2');
  assert.equal(drillStage(back), 'addsub'); assert.equal('stage' in back, false); assert.equal(back.addsub.level, 'carry2');
  assert.equal(drillChoice({}), 'carry1');
});

import { lockStage } from '../site/js/logic/drills.js';
test('곱셈·나눗셈으로 한 번 넘어가면 구구단 한 문제가 느려져도 돌아가지 않음', () => {
  let stars = {}; for (let a = 2; a <= 9; a++) for (let b = 1; b <= 9; b++) stars = recordTimes(stars, `${a}x${b}`, true, 2000);
  const d = lockStage({ addsub: { level: 'mix', passed: true }, times: { stats: stars } });
  assert.equal(d.stage, 'muldiv');
  assert.equal(drillStage({ ...d, times: { stats: recordTimes(stars, '7x3', true, 3500) } }), 'muldiv');   // 7단 별이 꺼져도
  const notYet = { addsub: { level: 'mix', passed: true } };
  assert.equal(lockStage(notYet), notYet);   // 아직 아니면 그대로
});

test('0이 있는 뺄셈은 0인 자리에서 받아내림을 한다 (130 − 49, 302 − 158)', () => {
  // 0인 자리가 받아내림을 하는지: 그 자리 수 0에서 (아래 자리에 빌려준 1을 빼고) 아래 수를 뺄 수 없으면 받아내림
  const borrowsAtZero = (a, b) => { let c = 0; for (let k = 0; k < 3; k++) { const da = Math.floor(a / 10 ** k) % 10, db = Math.floor(b / 10 ** k) % 10, nb = da - c < db ? 1 : 0; if (da === 0 && nb) return true; c = nb; } return false; };
  assert.deepEqual([[130, 49], [302, 158], [410, 120], [360, 170]].map(([a, b]) => borrowsAtZero(a, b)), [true, true, false, false]);
  for (const p of all(() => addsubProblem('zero', rng))) assert.ok(borrowsAtZero(p.a, p.b), `${p.a} − ${p.b}`);
});
