// 교과 문제(할 일 study). 하루에 과목별로 몇 문제씩 내는지 (2단계 4.4).
import { weekday, addDays } from './dates.js';
import { getJson } from './content.js';

export const STUDY_MIX = { grade3: { 국어: 3, 수학: 3, 과학: 2, 사회: 2 }, grade1: { 국어: 5, 수학: 5 } };
// curriculum.json mathLessonsFrom(월요일) 주부터 3학년 수학은 앱 수업이 맡는다 (수학 수업 스펙 6.7). 앱은 과목 수를 쓰지 않고 검사기만 쓴다.
export const LESSON_MIX = { grade3: { 국어: 3, 과학: 2, 사회: 2 }, grade1: STUDY_MIX.grade1 };
export const studyMixFor = (monday, curriculum) => (curriculum?.mathLessonsFrom && monday >= curriculum.mathLessonsFrom ? LESSON_MIX : STUDY_MIX);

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
