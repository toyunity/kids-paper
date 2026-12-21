import test from 'node:test'; import assert from 'node:assert/strict';
import { localDateStr, weekday, addDays } from '../site/js/logic/dates.js';
import { defaultSchedule, tasksFor, openDates, pastDates, bookPagesFor, dayTasks } from '../site/js/logic/schedule.js';
import { addKid, emptyState } from '../site/js/logic/state.js';

test('현지 날짜 (Review Focus 1)', () => {
  assert.equal(localDateStr(new Date(2027, 0, 11, 7, 0)), '2027-01-11');
  assert.equal(weekday('2027-01-11'), 1); assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});
test('기본 스케줄', () => {
  const k = (level, books = []) => ({ level, schedule: defaultSchedule(level), books });
  assert.deepEqual(tasksFor(k('grade3'), '2027-01-11'), ['paper','study','lesson','times','muldiv']);   // 연산 매일, 리코더·책 읽기 없음, 수학 수업 월~금
  assert.deepEqual(tasksFor(k('grade3'), '2027-01-12'), ['paper','study','lesson','times','muldiv']);
  assert.deepEqual(tasksFor(k('grade3'), '2027-01-16'), ['review']);
  assert.deepEqual(tasksFor(k('grade1'), '2027-01-11'), ['paper','study','trace','calc']);
  assert.deepEqual(tasksFor(k('grade1'), '2027-01-16'), ['review']);
  assert.deepEqual(tasksFor(k('preschool'), '2027-01-11'), ['paper','trace','calc']);
  assert.deepEqual(tasksFor(k('preschool'), '2027-01-16'), []);
  assert.deepEqual(tasksFor(k('grade3'), '2027-01-17'), []);
  const kor = { id:'kor', weekdays:[1,2,3,4,5], from:1, to:80, start:'2027-01-04', end:'2027-01-29', doneTo:0 };
  assert.ok(tasksFor(k('grade3', [kor]), '2027-01-12').includes('book:kor'));
  assert.ok(!tasksFor(k('grade3', [{ ...kor, from:null }]), '2027-01-12').includes('book:kor'));
});
test('dayTasks: 그날 교과 문제가 없으면 study를 뺌, 옛 시간표도 그대로', () => {
  const k = level => ({ level, schedule: defaultSchedule(level), books: [] });
  assert.ok(!dayTasks(k('grade3'), '2027-01-11', true, []).includes('study'));
  assert.ok(dayTasks(k('grade3'), '2027-01-11', true).includes('study'));
  assert.deepEqual(dayTasks(k('grade3'), '2027-01-11', false, []), ['lesson','times','muldiv']);
  const old = { level: 'grade3', books: [], schedule: { 0: [], 1: ['paper','times','reading'], 2: [], 3: [], 4: [], 5: [], 6: [] } };
  assert.deepEqual(dayTasks(old, '2027-01-11', true, []), ['paper','times']);
  assert.deepEqual(dayTasks(old, '2027-01-11', true), ['paper','times']);
});
test('dayTasks: 수업이 없으면(hasLesson false) lesson을 뺌', () => {
  const k = level => ({ level, schedule: defaultSchedule(level), books: [] });
  assert.ok(!dayTasks(k('grade3'), '2027-01-11', true, ['study'], false).includes('lesson'));
  assert.ok(dayTasks(k('grade3'), '2027-01-11', true, true).includes('lesson'));
});
test('addKid가 기본 스케줄을 채움', () => {
  const kid = addKid(emptyState(), { name:'하늘', level:'grade3' }).kids[0];
  assert.deepEqual(kid.schedule, defaultSchedule('grade3'));
});
test('openDates', () => assert.deepEqual(openDates('2027-01-12'), ['2027-01-11','2027-01-12']));
test('교재 진도 나누기', () => {
  const b = { weekdays:[1,2,3,4,5], from:1, to:80, start:'2027-01-04', end:'2027-01-29', doneTo:0 };
  assert.deepEqual(bookPagesFor(b, '2027-01-04'), { from:1, to:4 });
  assert.deepEqual(bookPagesFor({ ...b, doneTo:40 }, '2027-01-18'), { from:41, to:44 });
  assert.deepEqual(bookPagesFor(b, '2027-01-25'), { from:1, to:16 });   // 밀리면 남은 날로 다시 나눔
  assert.equal(bookPagesFor(b, '2027-01-30'), null);
  assert.equal(bookPagesFor({ ...b, doneTo:80 }, '2027-01-20'), null);
  assert.equal(bookPagesFor(b, '2027-01-09'), null);                    // 토요일
  assert.equal(bookPagesFor(b, '2027-01-01'), null);                    // 시작 전
});

test('신문이 없는 날은 신문·따라 쓰기를 빼고 셈', async () => {
  const { dayTasks } = await import('../site/js/logic/schedule.js');
  const kid = { schedule: defaultSchedule('grade1'), books: [] };
  assert.deepEqual(dayTasks(kid, '2027-01-11', true), ['paper', 'study', 'trace', 'calc']);
  assert.deepEqual(dayTasks(kid, '2027-01-11', false), ['study', 'calc']);
});

test('저장된 일정에 남은 리코더·책 읽기는 할 일로 나오지 않는다 (Review Focus 5)', () => {
  const old = { level: 'grade3', books: [], schedule: { 0: [], 1: ['paper', 'recorder', 'times', 'reading'], 2: [], 3: [], 4: [], 5: [], 6: ['reading', 'review'] } };
  assert.deepEqual(tasksFor(old, '2027-01-11'), ['paper', 'times']);
  assert.deepEqual(tasksFor(old, '2027-01-16'), ['review']);
});

test('dayTasks: study 한 줄을 그날 과목 할 일로 바꿔 끼움', () => {
  const k = { level: 'grade3', schedule: defaultSchedule('grade3'), books: [] };
  assert.deepEqual(dayTasks(k, '2027-01-11', true, ['study:국어', 'study:과학']), ['paper', 'study:국어', 'study:과학', 'lesson', 'times', 'muldiv']);
  assert.deepEqual(dayTasks(k, '2027-01-11', true, []), ['paper', 'lesson', 'times', 'muldiv']);
  assert.deepEqual(dayTasks(k, '2027-01-11', true), ['paper', 'study', 'lesson', 'times', 'muldiv']);
});

test('pastDates: 그제부터 4주 전까지 평일, 최근 것부터', () => {
  const ds = pastDates('2026-12-21');   // 월요일: 어제(일)·오늘은 홈 칸이 맡는다
  assert.equal(ds[0], '2026-12-18');
  assert.ok(ds.every(d => d < '2026-12-20' && d >= addDays('2026-12-21', -28) && weekday(d) % 6));
  assert.deepEqual(ds.slice(0, 6), ['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11']);
  assert.equal(ds.length, 20);   // 4주 × 평일 5일 (11-23 ~ 12-18)
});
