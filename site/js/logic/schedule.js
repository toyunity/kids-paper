// 요일별 할 일과 교재 하루 분량 (스펙 6.4)
import { weekday, addDays } from './dates.js';

const week = (mwf, tt, sat) => ({ 0: [], 1: mwf, 2: tt, 3: mwf, 4: tt, 5: mwf, 6: sat });
const DEFAULTS = {
  // 3학년: 수학 수업·연산 매일 — 수학 수업 스펙 6.6
  grade3: () => week(['paper', 'study', 'lesson', 'times', 'muldiv'], ['paper', 'study', 'lesson', 'times', 'muldiv'], ['review']),
  grade1: () => week(['paper', 'study', 'trace', 'calc'], ['paper', 'study', 'trace', 'calc'], ['review']),
  preschool: () => week(['paper', 'trace', 'calc'], ['paper', 'trace', 'calc'], []),
};
// 없앤 할 일(재미 활동 스펙 3.2). 이미 저장된 일정에 남아 있어도 할 일로 세지 않는다.
export const REMOVED_TASKS = ['reading', 'recorder'];
export const defaultSchedule = level => DEFAULTS[level]();

export function tasksFor(kid, date) {
  const books = kid.books.filter(b => bookPagesFor(b, date)).map(b => `book:${b.id}`);
  return [...(kid.schedule[weekday(date)] ?? []).filter(t => !REMOVED_TASKS.includes(t)), ...books];
}

export const openDates = today => [addDays(today, -1), today];
// 지난 신문·문제 칸: 그제부터 4주 전까지 평일, 최근 것부터 (어제·오늘은 홈 칸이 맡는다)
export const pastDates = today => Array.from({ length: 27 }, (_, i) => addDays(today, -(i + 2))).filter(d => weekday(d) % 6);

export function bookPagesFor(book, date) {
  const { from, to, start, end, weekdays, doneTo = 0 } = book;
  if (from == null || to == null || !start || !end) return null;
  if (date < start || date > end || !weekdays.includes(weekday(date))) return null;
  const done = Math.max(doneTo, from - 1);
  if (done >= to) return null;
  let days = 0;
  for (let d = date; d <= end; d = addDays(d, 1)) if (weekdays.includes(weekday(d))) days++;
  return { from: done + 1, to: Math.min(to, done + Math.ceil((to - done) / days)) };
}

// 그날 신문이 없으면(비축분도 없음) 신문과 따라 쓰기를, 수업이 없으면 lesson을 빼고 센다.
// study 한 줄은 그날의 교과 문제 할 일 목록(studyTasks: 과목별, 한 칸, 또는 없음)으로 바꿔 끼운다.
export const dayTasks = (kid, date, hasIssue, study = ['study'], hasLesson = true) => tasksFor(kid, date)
  .flatMap(t => (t === 'study' ? study : [t]))
  .filter(t => (hasIssue || (t !== 'paper' && t !== 'trace')) && (hasLesson || t !== 'lesson'));
