// 수학 수업 진도 — 순수 함수만. 기록은 kidRec.lessons.math3 (예전 기록에는 없음 → 빈 값으로 본다).
import { getJson } from './content.js';

const EMPTY = { passed: [], tries: {}, fails: {}, wordMode: 'frame', frameStreak: 0 };
export const progressOf = kidRec => ({ ...EMPTY, ...kidRec.lessons?.math3 });
const withProg = (kidRec, prog) => ({ ...kidRec, lessons: { ...kidRec.lessons, math3: prog } });

export const lessonList = index => (index?.math3 ?? []).flatMap(u => u.lessons.map(l => ({ id: l.id, title: l.title, unit: u.unit, unitTitle: u.title })));
export const currentLesson = (index, kidRec) => {
  const done = progressOf(kidRec).passed;
  return lessonList(index).find(l => !done.includes(l.id)) ?? null;
};
// 수업 파일이 없으면(null) 할 일 없음, 인터넷이 없으면(undefined) 있다고 보고 보여 준다.
export const hasLessonOn = (index, kidRec) => index === undefined || !!currentLesson(index, kidRec);

export const checkSetIndex = (prog, id) => (prog.tries[id] ?? 0) % 2;
export const mustLearn = (prog, id) => !prog.tries[id] || (prog.fails[id] ?? 0) >= 2;
export const needsHelp = (prog, id) => (prog.fails[id] ?? 0) >= 2 && !prog.passed.includes(id);

export function finishLesson(kidRec, id, { passed, frames }) {
  const p = progressOf(kidRec);
  let streak = p.frameStreak;
  for (const ok of frames) streak = ok ? streak + 1 : 0;
  return withProg(kidRec, {
    ...p,
    passed: passed && !p.passed.includes(id) ? [...p.passed, id] : p.passed,
    tries: { ...p.tries, [id]: (p.tries[id] ?? 0) + 1 },
    fails: { ...p.fails, [id]: passed ? 0 : (p.fails[id] ?? 0) + 1 },
    frameStreak: streak,
    wordMode: p.wordMode === 'frame' && streak >= 10 ? 'write' : p.wordMode,
  });
}
export function markPassed(kidRec, id) {
  const p = progressOf(kidRec);
  return withProg(kidRec, { ...p, passed: p.passed.includes(id) ? p.passed : [...p.passed, id], fails: { ...p.fails, [id]: 0 } });
}
export const setWordMode = (kidRec, mode) => withProg(kidRec, { ...progressOf(kidRec), wordMode: mode, frameStreak: 0 });

// 같이 풀기 예제 i(0부터, 모두 n개): 첫 예제는 모든 단계에 흐린 답, 마지막은 없음, 사이는 뒤에서 i개를 비운다.
export const fadedSteps = (i, n, steps) => Array.from({ length: steps }, (_, k) => i < n - 1 && k < steps - i);

export const targetUnit = (index, date) => (index?.math3 ?? []).filter(u => u.from <= date).at(-1) ?? null;

export async function loadLessonIndex() {
  try { return await getJson('content/lessons/index.json'); } catch (e) { return / 404$/.test(e.message) ? null : undefined; }
}
export const loadLesson = id => getJson(`content/lessons/${id}.json`);

// 하루 확인용: 틀린 문제 하나를 글 몇 줄로. given이 없거나 모양이 달라도 깨지지 않는다.
export function wrongView({ where, item, given }) {
  const base = { where: where === 'practice' ? '혼자 풀기' : '확인', explain: item.explain };
  if (item.type === 'word') return { ...base, q: item.text, explain: `${item.model} ${item.explain}`, answer: `${item.answer}${item.unit}`,
    given: `${given?.answer ?? ''}${given?.unit ?? ''}${given?.ask && given.ask !== item.ask ? ` (묻는 것: ${given.ask})` : ''}` };
  if (item.type === 'choice') return { ...base, q: item.q, given: item.options[given] ?? '', answer: item.options[item.answer] };
  if (item.type === 'ox') return { ...base, q: item.q, given: given == null ? '' : given ? 'O' : 'X', answer: item.answer ? 'O' : 'X' };
  return { ...base, q: item.q ?? item.check, given: given == null ? '' : String(given), answer: String(item.answer) };
}
