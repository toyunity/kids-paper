import test from 'node:test'; import assert from 'node:assert/strict';
import { dayComplete, applyStamp, markRedo, weekComplete, addBonus, stampCount, rewardsDue, nextReward, upsertReward, removeReward, giveReward } from '../site/js/logic/stamps.js';

const done = ids => ({ tasks: Object.fromEntries(ids.map(i => [i, { done: true }])), redo: [] });
test('하루 완료', () => {
  assert.equal(dayComplete(done(['paper','reading']), ['paper','reading','review']), true);
  assert.equal(dayComplete(done(['paper']), ['paper','reading']), false);
});
test('도장은 하루 한 번 (Review Focus 4)', () => {
  let r = { days:{}, stamps:[], reading:[] };
  r = applyStamp(applyStamp(r, '2027-01-11'), '2027-01-11');
  assert.equal(stampCount(r), 1);
});
test('다시 하기', () => {
  const r = markRedo({ days:{ '2027-01-11': done(['paper']) }, stamps:[] }, '2027-01-11', 'paper');
  assert.equal(r.days['2027-01-11'].tasks.paper.done, false);
  assert.deepEqual(r.days['2027-01-11'].redo, ['paper']);
});
test('금요일 한 주 완료', () => {
  const days = Object.fromEntries(['11','12','13','14','15'].map(d => ['2027-01-' + d, done(['paper'])]));
  assert.equal(weekComplete({ days }, '2027-01-15'), true);
  const { ['2027-01-13']: _, ...missing } = days;
  assert.equal(weekComplete({ days: missing }, '2027-01-15'), false);
  assert.equal(weekComplete({ days }, '2027-01-14'), false);
});
test('보너스는 같은 이유로 한 번', () => {
  let r = { days:{}, stamps:[] };
  r = addBonus(addBonus(r, '2027-01-15', 'week:2027-01-15'), '2027-01-15', 'week:2027-01-15');
  r = addBonus(r, '2027-01-15', 'book:0');
  assert.equal(stampCount(r), 2);
});
test('리워드는 부모가 정함', () => {
  let kid = { rewards: [] };
  assert.equal(nextReward(kid, 3), null);                              // 없으면 null (도장 개수만 보여 줌)
  kid = upsertReward(kid, { at: 20, label: '보드게임' });
  kid = upsertReward(kid, { at: 10, label: '아이스크림' });
  assert.deepEqual(kid.rewards.map(r => r.at), [10, 20]);
  assert.deepEqual(upsertReward(kid, { at: 0, label: 'x' }), kid);     // 잘못된 값은 무시
  const id = kid.rewards[0].id;
  kid = giveReward(kid, id, '2027-01-20');
  assert.equal(kid.rewards[0].givenAt, '2027-01-20');
  assert.deepEqual(removeReward(kid, id), kid);                        // 지급한 건 못 지움
  assert.deepEqual(upsertReward(kid, { id, at: 5, label: '바꿈' }), kid);
});
test('리워드', () => {
  const kid = { rewards: [{ id:'a', at:10, label:'아이스크림', givenAt:'2027-01-20' }, { id:'b', at:20, label:'보드게임', givenAt:null }] };
  assert.equal(nextReward(kid, 12).label, '보드게임');
  assert.deepEqual(rewardsDue(kid, 21).map(r => r.label), ['보드게임']);
});

import { doneTask } from '../site/js/logic/stamps.js';
test('할 일 완료 기록', () => {
  const r = doneTask({ days:{ '2027-01-11': { tasks:{ paper:{ done:false } }, redo:['paper'] } }, stamps:[] }, '2027-01-11', 'paper', { correct: 2 }, 'T');
  assert.deepEqual(r.days['2027-01-11'], { tasks:{ paper:{ done:true, at:'T', data:{ correct:2 } } }, redo:[] });
  const r2 = doneTask({ days:{}, stamps:[] }, '2027-01-12', 'times', null, 'T');
  assert.equal(r2.days['2027-01-12'].tasks.times.done, true);
});
test('수업 칸은 다시 하기가 없다: done·redo 그대로', () => {
  const rec = { days: { '2026-12-21': { tasks: { lesson: { done: true } }, redo: [] } } };
  const r = markRedo(rec, '2026-12-21', 'lesson');
  assert.equal(r.days['2026-12-21'].tasks.lesson.done, true);
  assert.deepEqual(r.days['2026-12-21'].redo, []);
});
