import test from 'node:test'; import assert from 'node:assert/strict';
import { progressOf, lessonList, currentLesson, hasLessonOn, checkSetIndex, mustLearn, needsHelp, finishLesson, markPassed, setWordMode, fadedSteps, targetUnit } from '../site/js/logic/lessons.js';

const INDEX = { math3: [
  { unit: 'm3-1', title: '덧셈과 뺄셈', from: '2026-12-07', lessons: [{ id: 'm3-1-01', title: '가' }, { id: 'm3-1-02', title: '나' }] },
  { unit: 'm3-2', title: '평면도형', from: '2026-12-21', lessons: [{ id: 'm3-2-01', title: '다' }] },
] };
const rec = (lessons) => ({ days: {}, stamps: [], drills: {}, reading: [], bookmarks: {}, ...(lessons ? { lessons } : {}) });

test('예전 기록에는 lessons가 없다', () => {
  assert.deepEqual(progressOf(rec()), { passed: [], tries: {}, fails: {}, wordMode: 'frame', frameStreak: 0 });
  assert.equal(currentLesson(INDEX, rec()).id, 'm3-1-01');
});
test('지금 수업 = 아직 통과하지 않은 첫 수업, 다 마치면 수업 할 일이 없다', () => {
  assert.deepEqual(lessonList(INDEX).map(l => l.id), ['m3-1-01', 'm3-1-02', 'm3-2-01']);
  assert.equal(lessonList(INDEX)[2].unitTitle, '평면도형');
  const all = rec({ math3: { passed: ['m3-1-01', 'm3-1-02', 'm3-2-01'] } });
  assert.equal(currentLesson(INDEX, all), null);
  assert.equal(hasLessonOn(INDEX, all), false);
  assert.equal(hasLessonOn(null, rec()), false);        // 수업 파일이 없음
  assert.equal(hasLessonOn(undefined, all), true);      // 인터넷 없음: 있다고 보고 보여 준다 (Review Focus 2)
});
test('놓친 날: 어제 칸에서 통과하면 오늘 칸은 다음 수업, 실패하면 같은 수업 두 번째 벌 (Review Focus 1)', () => {
  const passed = finishLesson(rec(), 'm3-1-01', { passed: true, frames: [] });
  assert.equal(currentLesson(INDEX, passed).id, 'm3-1-02');
  const failed = finishLesson(rec(), 'm3-1-01', { passed: false, frames: [] });
  assert.equal(currentLesson(INDEX, failed).id, 'm3-1-01');
  assert.equal(checkSetIndex(progressOf(failed), 'm3-1-01'), 1);
  assert.equal(checkSetIndex(progressOf(rec()), 'm3-1-01'), 0);
});
test('알아보기 건너뛰기와 도움 표시', () => {
  let r = rec();
  assert.equal(mustLearn(progressOf(r), 'm3-1-01'), true);                 // 첫 시도
  r = finishLesson(r, 'm3-1-01', { passed: false, frames: [] });
  assert.equal(mustLearn(progressOf(r), 'm3-1-01'), false);                // 한 번 더: 건너뛸 수 있음
  assert.equal(needsHelp(progressOf(r), 'm3-1-01'), false);
  r = finishLesson(r, 'm3-1-01', { passed: false, frames: [] });
  assert.equal(mustLearn(progressOf(r), 'm3-1-01'), true);                 // 두 번 연달아 실패
  assert.equal(needsHelp(progressOf(r), 'm3-1-01'), true);
  assert.equal(checkSetIndex(progressOf(r), 'm3-1-01'), 0);                // 세 번째는 첫 벌
  const p = markPassed(r, 'm3-1-01');                                      // 부모가 통과로 표시 (Review Focus 5)
  assert.equal(needsHelp(progressOf(p), 'm3-1-01'), false);
  assert.equal(currentLesson(INDEX, p).id, 'm3-1-02');
  assert.deepEqual(progressOf(markPassed(p, 'm3-1-01')).passed, ['m3-1-01']);   // 두 번 눌러도 한 번
});
test('빈칸 풀이를 연달아 10번 다 맞히면 다음 수업부터 직접 쓰기', () => {
  let r = finishLesson(rec(), 'm3-1-01', { passed: true, frames: Array(9).fill(true) });
  assert.equal(progressOf(r).frameStreak, 9); assert.equal(progressOf(r).wordMode, 'frame');
  r = finishLesson(r, 'm3-1-02', { passed: true, frames: [false, true] });
  assert.equal(progressOf(r).frameStreak, 1);                                  // 끊기면 처음부터
  r = finishLesson(r, 'm3-1-02', { passed: true, frames: Array(9).fill(true) });
  assert.equal(progressOf(r).wordMode, 'write');
  r = setWordMode(r, 'frame');                                                 // 부모가 되돌림
  assert.deepEqual([progressOf(r).wordMode, progressOf(r).frameStreak], ['frame', 0]);
});
test('같이 풀기 도움 줄이기', () => {
  assert.deepEqual(fadedSteps(0, 3, 4), [true, true, true, true]);     // 첫 예제: 모두 흐린 답
  assert.deepEqual(fadedSteps(1, 3, 4), [true, true, true, false]);    // 다음: 하나 비움
  assert.deepEqual(fadedSteps(2, 3, 4), [false, false, false, false]); // 마지막: 모두 비움
  assert.deepEqual(fadedSteps(1, 2, 3), [false, false, false]);
});
test('목표 진도', () => {
  assert.equal(targetUnit(INDEX, '2026-12-09').unit, 'm3-1');
  assert.equal(targetUnit(INDEX, '2026-12-21').unit, 'm3-2');
  assert.equal(targetUnit(INDEX, '2026-12-01'), null);
});

test('틀린 문제 한 칸: 문제 글, 아이 답, 정답, 풀이', async () => {
  const { wrongView } = await import('../site/js/logic/lessons.js');
  const num = wrongView({ where: 'check', item: { type: 'num', check: '341 + 226', answer: 567, explain: 'e' }, given: 557 });
  assert.deepEqual(num, { where: '확인', q: '341 + 226', given: '557', answer: '567', explain: 'e' });
  const ch = wrongView({ where: 'practice', item: { type: 'choice', q: 'Q', options: ['6', '60'], answer: 1, explain: 'e' }, given: 0 });
  assert.deepEqual([ch.where, ch.given, ch.answer], ['혼자 풀기', '6', '60']);
  const ox = wrongView({ where: 'practice', item: { type: 'ox', q: 'Q', answer: true, explain: 'e' }, given: false });
  assert.deepEqual([ox.given, ox.answer], ['X', 'O']);
  const w = wrongView({ where: 'check', item: { type: 'word', text: 'T', ask: 'A', answer: 386, unit: '장', model: 'M', explain: 'e' }, given: { ask: 'B', answer: 300, unit: '명' } });
  assert.deepEqual([w.q, w.given, w.answer, w.explain], ['T', '300명 (묻는 것: B)', '386장', 'M e']);
  assert.equal(wrongView({ where: 'check', item: { type: 'num', check: '1 + 1', answer: 2, explain: 'e' } }).given, '');
});
