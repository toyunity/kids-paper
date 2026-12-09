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
// 홈 칸으로 펼친 교과 문제 할 일(재미 활동 스펙 3.3): 그날 문제의 과목마다 study:<과목>.
// 예전 기록(tasks.study)이 있는 날과 인터넷이 없어 문제 파일을 모르는 날은 '교과 문제' 한 칸.
export const SUBJECTS = ['국어', '수학', '과학', '사회'];
const rank = s => (SUBJECTS.includes(s) ? SUBJECTS.indexOf(s) : SUBJECTS.length);
export function studyTasks(file, level, date, dayRec) {
  if (dayRec?.tasks?.study || file === undefined) return ['study'];
  const items = studyFor(file, level, date);
  return items ? [...new Set(items.map(q => q.subject))].sort((a, b) => rank(a) - rank(b)).map(s => `study:${s}`) : [];
}
export const isStudy = t => t === 'study' || t.startsWith('study:');

export const answerText = q => (q.type === 'ox' ? (q.answer ? 'O' : 'X') : q.options[q.answer]);

// 토요일 복습에 다시 낼, 그 주에 틀린 교과 문제
export const reviewStudyItems = (kidRec, dates) => dates.flatMap(d => Object.entries(kidRec.days?.[d]?.tasks ?? {}).filter(([t]) => isStudy(t)).flatMap(([, r]) => r?.data?.wrong ?? []));
