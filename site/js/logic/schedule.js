// 요일별 할 일과 교재 하루 분량 (스펙 6.4)
import { weekday, addDays } from './dates.js';

const week = (mwf, tt, sat) => ({ 0: [], 1: mwf, 2: tt, 3: mwf, 4: tt, 5: mwf, 6: sat });
const DEFAULTS = {
  // 3학년: 수학 수업·연산 매일, 리코더는 기본에서 뺌(부모가 다시 켤 수 있음) — 수학 수업 스펙 6.6
  grade3: () => week(['paper', 'study', 'lesson', 'times', 'muldiv', 'reading'], ['paper', 'study', 'lesson', 'times', 'muldiv', 'reading'], ['reading', 'review']),
  grade1: () => week(['paper', 'study', 'trace', 'calc', 'reading'], ['paper', 'study', 'trace', 'calc', 'reading'], ['reading', 'review']),
  preschool: () => week(['paper', 'trace', 'calc', 'reading'], ['paper', 'trace', 'calc', 'reading'], ['reading']),
};
export const defaultSchedule = level => DEFAULTS[level]();

export function tasksFor(kid, date) {
  const books = kid.books.filter(b => bookPagesFor(b, date)).map(b => `book:${b.id}`);
  return [...(kid.schedule[weekday(date)] ?? []), ...books];
}

export const openDates = today => [addDays(today, -1), today];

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

// 그날 신문이 없으면(비축분도 없음) 신문과 따라 쓰기를, 교과 문제가 없으면 study를, 수업이 없으면 lesson을 빼고 센다.
export const dayTasks = (kid, date, hasIssue, hasStudy = true, hasLesson = true) => tasksFor(kid, date)
  .filter(t => (hasIssue || (t !== 'paper' && t !== 'trace')) && (hasStudy || t !== 'study') && (hasLesson || t !== 'lesson'));
