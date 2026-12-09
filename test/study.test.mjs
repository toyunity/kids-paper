import test from 'node:test'; import assert from 'node:assert/strict';
import { mondayOf, problemsPath, studyFor, reviewStudyItems, studyTasks, answerText } from '../site/js/logic/study.js';

const p = n => ({ subject: '국어', unit: 'k3-1', type: 'ox', q: `문제 ${n}`, answer: true, explain: '풀이' });
const file = { week: '2026-12-07', levels: { grade3: { '2026-12-08': Array.from({ length: 10 }, (_, i) => p(i)) }, grade1: { '2026-12-08': [] } } };

test('mondayOf: 그 주 월요일 (일요일은 앞 주)', () => {
  assert.equal(mondayOf('2026-12-07'), '2026-12-07');
  assert.equal(mondayOf('2026-12-11'), '2026-12-07');
  assert.equal(mondayOf('2026-12-12'), '2026-12-07');
  assert.equal(mondayOf('2026-12-13'), '2026-12-07');
  assert.equal(mondayOf('2027-01-01'), '2026-12-28');
  assert.equal(problemsPath('2026-12-09'), 'content/problems/2026-12-07.json');
});
test('studyFor: 그날 그 학년 문제, 없으면 null', () => {
  assert.equal(studyFor(file, 'grade3', '2026-12-08').length, 10);
  assert.equal(studyFor(file, 'grade3', '2026-12-09'), null);
  assert.equal(studyFor(file, 'grade1', '2026-12-08'), null);   // 빈 목록
  assert.equal(studyFor(file, 'preschool', '2026-12-08'), null);
  assert.equal(studyFor(null, 'grade3', '2026-12-08'), null);
});
test('studyTasks: 인터넷이 없으면(undefined) 교과 문제 한 칸, 파일이 없으면(null) 없음', () => {
  assert.deepEqual(studyTasks(undefined, 'grade3', '2026-12-09'), ['study']);
  assert.deepEqual(studyTasks(null, 'grade3', '2026-12-08'), []);
  assert.deepEqual(studyTasks(file, 'grade3', '2026-12-08'), ['study:국어']);
  assert.deepEqual(studyTasks(file, 'grade3', '2026-12-09'), []);
});
test('answerText: 정답을 글로', () => {
  assert.equal(answerText({ type: 'ox', answer: false }), 'X');
  assert.equal(answerText({ type: 'choice', options: ['50', '60'], answer: 1 }), '60');
});
test('reviewStudyItems: 그 날들의 틀린 교과 문제를 모음', () => {
  const rec = { days: {
    '2026-12-07': { tasks: { study: { done: true, data: { correct: 9, total: 10, wrong: [p(1)] } } } },
    '2026-12-08': { tasks: { paper: { done: true } } },
    '2026-12-09': { tasks: { study: { done: true, data: { correct: 8, total: 10, wrong: [p(2), p(3)] } } } },
  } };
  assert.deepEqual(reviewStudyItems(rec, ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']), [p(1), p(2), p(3)]);
  assert.deepEqual(reviewStudyItems({ days: {} }, ['2026-12-07']), []);
});
test('reviewStudyItems: 수학 수업에서 틀린 문제는 넣지 않음 (스펙 6.9)', () => {
  const rec = { days: { '2026-12-09': { tasks: {
    study: { done: true, data: { correct: 9, total: 10, wrong: [p(1)] } },
    lesson: { done: true, data: { lesson: 'm3-1-01', passed: false, wrong: [{ where: 'check', item: { type: 'num', check: '341 + 226', answer: 567 }, given: 557 }] } },
  } } } };
  assert.deepEqual(reviewStudyItems(rec, ['2026-12-09']), [p(1)]);
});

const wk = { levels: { grade3: { '2026-12-21': [{ subject: '사회' }, { subject: '국어' }, { subject: '과학' }, { subject: '국어' }] } } };
test('그날 문제의 과목마다 할 일, 국어·수학·과학·사회 순서', () =>
  assert.deepEqual(studyTasks(wk, 'grade3', '2026-12-21', undefined), ['study:국어', 'study:과학', 'study:사회']));
test('예전 기록(tasks.study)이 있는 날은 한 칸 (Review Focus 3)', () =>
  assert.deepEqual(studyTasks(wk, 'grade3', '2026-12-21', { tasks: { study: { done: true } } }), ['study']));
test('문제 파일을 모르면(인터넷 없음) 한 칸 (Review Focus 4)', () =>
  assert.deepEqual(studyTasks(undefined, 'grade3', '2026-12-21', { tasks: { 'study:국어': { done: true } } }), ['study']));
test('문제가 없는 날은 없음', () => assert.deepEqual(studyTasks(wk, 'grade3', '2026-12-22', undefined), []));
test('복습은 과목 기록과 예전 기록에서 모두 모은다', () => {
  const rec = { days: { a: { tasks: { 'study:국어': { data: { wrong: [1] } }, 'study:사회': { data: { wrong: [2] } } } }, b: { tasks: { study: { data: { wrong: [3] } } } } } };
  assert.deepEqual(reviewStudyItems(rec, ['a', 'b']), [1, 2, 3]);
});
