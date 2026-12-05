// 교과 문제(할 일 study). 하루에 과목별로 몇 문제씩 내는지 (2단계 4.4).
import { weekday, addDays } from './dates.js';
import { getJson } from './content.js';

export const STUDY_MIX = { grade3: { 국어: 3, 수학: 3, 과학: 2, 사회: 2 }, grade1: { 국어: 5, 수학: 5 } };

export const mondayOf = date => addDays(date, weekday(date) === 0 ? -6 : 1 - weekday(date));
export const problemsPath = date => `content/problems/${mondayOf(date)}.json`;

export function studyFor(file, level, date) {
  const list = file?.levels?.[level]?.[date];
  return Array.isArray(list) && list.length ? list : null;
}

// 문제 파일: 없으면(404) null, 인터넷이 없으면 undefined — 신문처럼 있다고 보고 할 일을 보여 준다.
export async function loadProblems(date) {
  try { return await getJson(problemsPath(date)); } catch (e) { return / 404$/.test(e.message) ? null : undefined; }
}
export const hasStudyOn = (file, level, date) => file === undefined || !!studyFor(file, level, date);

export const answerText = q => (q.type === 'ox' ? (q.answer ? 'O' : 'X') : q.options[q.answer]);

// 토요일 복습에 다시 낼, 그 주에 틀린 교과 문제
export const reviewStudyItems = (kidRec, dates) => dates.flatMap(d => kidRec.days?.[d]?.tasks?.study?.data?.wrong ?? []);
