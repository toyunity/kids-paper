// 학습지(구몬 대신, 그림 학습지 스펙 5.2·8.1): 잘게 나눈 단계, 한 장 10문제, 3장 연속 통과하면 다음 단계.
// 기록은 kidRec.worksheet. 예전 연산 기록(kidRec.drills)은 지우지 않고, 처음 한 번 시작 단계를 정하는 데만 쓴다.
import { mulProblem, divProblem, MUL_LEVELS, DIV_LEVELS } from './drills.js';
import { doneTask } from './stamps.js';
import { columnSteps } from '../ui/figs.js';
import { coinable } from '../ui/coins.js';

export const G3_LEVELS = ['add0', 'addC1', 'addC10', 'addC2', 'sub0', 'subB1', 'subB10', 'subB2', 'subZero', 'mixAS', 'muldiv'];
export const G1_LEVELS = ['split10', 'add9', 'sub9', 'make10', 'addC', 'subB', 'twoOne', 'mix1'];
export const LEVEL_NAME = {
  add0: '받아올림 없는 덧셈', addC1: '일의 자리 받아올림', addC10: '십의 자리 받아올림', addC2: '두 번 받아올림',
  sub0: '받아내림 없는 뺄셈', subB1: '십에서 일로 받아내림', subB10: '백에서 십으로 받아내림', subB2: '두 번 받아내림',
  subZero: '0이 있는 뺄셈', mixAS: '덧셈·뺄셈 섞기', muldiv: '곱셈·나눗셈',
  split10: '10까지 모으기·가르기', add9: '한 자리 덧셈', sub9: '한 자리 뺄셈', make10: '10 만들기',
  addC: '받아올림 있는 덧셈', subB: '받아내림 있는 뺄셈', twoOne: '두 자리와 한 자리', mix1: '섞기',
};
// 장마다 목표 시간: 처음에는 넉넉하게 (스펙 6)
export const TARGET_MS = Object.fromEntries([
  ...G3_LEVELS.map(l => [l, l === 'muldiv' ? 360000 : 300000]),
  ...G1_LEVELS.map(l => [l, 180000]),
]);

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const digit = (n, i) => Math.floor(n / 10 ** i) % 10;
const flags = (a, b, op, key) => columnSteps(a, b, op).places.slice(0, 2).map(p => p[key]).join('');   // 일·십의 자리, 예: '10'
const noZero = a => digit(a, 0) && digit(a, 1);
const SUB_FLAGS = { sub0: '00', subB1: '10', subB10: '01', subB2: '11' };
const ADD_FLAGS = { add0: '00', addC1: '10', addC10: '01', addC2: '11' };

export function problemFor(level, rng) {
  if (level === 'mixAS') return problemFor(G3_LEVELS[int(rng, 0, 8)], rng);
  if (level === 'mix1') return problemFor(G1_LEVELS[int(rng, 0, 6)], rng);
  for (;;) {
    if (level in ADD_FLAGS) {
      const a = int(rng, 100, 899), b = int(rng, 100, 899);
      if (a + b <= 999 && flags(a, b, '+', 'carryOut') === ADD_FLAGS[level]) return { op: '+', a, b, answer: a + b };
    } else if (level in SUB_FLAGS || level === 'subZero') {
      const a = int(rng, 100, 999), b = rng() < 0.3 ? int(rng, 10, 99) : int(rng, 100, 999);
      if (b >= a) continue;
      const st = columnSteps(a, b, '-').places;
      const ok = level === 'subZero' ? [0, 1].some(i => digit(a, i) === 0 && st[i].borrowOut)
        : (level === 'sub0' || noZero(a)) && flags(a, b, '-', 'borrowOut') === SUB_FLAGS[level];
      if (ok) return { op: '-', a, b, answer: a - b };
    } else if (level === 'split10') {
      const a = int(rng, 2, 10), b = int(rng, 1, a - 1);
      return { op: 'split', a, b, answer: a - b };
    } else if (level === 'add9') {
      const a = int(rng, 1, 8), b = int(rng, 1, 9 - a);
      return { op: '+', a, b, answer: a + b };
    } else if (level === 'sub9') {
      const a = int(rng, 2, 9), b = int(rng, 1, a);
      return { op: '-', a, b, answer: a - b };
    } else if (level === 'make10') {
      const a = int(rng, 1, 9);
      return { op: 'make10', a, b: 10, answer: 10 - a };
    } else if (level === 'addC') {
      const a = int(rng, 2, 9), b = int(rng, 2, 9);
      if (a + b > 10) return { op: '+', a, b, answer: a + b };
    } else if (level === 'subB') {
      const a = int(rng, 11, 18), b = int(rng, 2, 9);
      if (a % 10 < b && a - b < 10) return { op: '-', a, b, answer: a - b };
    } else if (level === 'twoOne') {
      const a = int(rng, 10, 99), b = int(rng, 1, 9), op = rng() < 0.5 ? '+' : '-';
      if (op === '+' ? a % 10 + b < 10 : a % 10 >= b) return { op, a, b, answer: op === '+' ? a + b : a - b };
    } else throw new Error(`모르는 단계: ${level}`);
  }
}

const SHOW = ['full', 'full', 'full', 'full', 'coins', 'coins', 'coins', 'none', 'none', 'none'];
// 곱셈·나눗셈 장은 곱셈 7문제와 나눗셈 3문제가 따로 그림을 줄인다(나눗셈도 그림을 보고 시작한다)
const SHOW_MD = ['full', 'full', 'full', 'coins', 'coins', 'none', 'none', 'full', 'coins', 'none'];
export function makeSheet(ws, rng) {
  const items = ws.level === 'muldiv'
    ? [...Array.from({ length: 7 }, () => ({ op: '×', ...mulProblem(ws.mul?.level ?? MUL_LEVELS[0], rng) })),
      ...Array.from({ length: 3 }, () => ({ op: '÷', ...divProblem(ws.div?.level ?? DIV_LEVELS[0], rng) }))]
    : Array.from({ length: 10 }, () => problemFor(ws.level, rng));
  const g3 = G3_LEVELS.includes(ws.level);
  return items.map((it, i) => ({
    ...it,
    show: coinable(it) ? (ws.level === 'muldiv' ? SHOW_MD : SHOW)[i] : 'none',
    layout: it.op === '÷' || it.op === 'split' || it.op === 'make10' ? 'row' : g3 || it.a >= 10 ? 'vertical' : 'row',
  }));
}

const num = s => (s == null || String(s).trim() === '' ? NaN : Number(s));
export function mathAnswerOk(item, value) {
  if (item.op === '÷') {
    const r = value?.r == null || value.r === '' ? 0 : num(value.r);
    return num(value?.q) === item.answer.q && (item.answer.r ? value?.r !== '' && r === item.answer.r : r === 0);
  }
  return num(value) === item.answer;
}

const OLD = { carry1: 'addC1', carry2: 'addC2', borrow1: 'subB1', borrow2: 'subB2', zero: 'subZero', mix: 'mixAS' };
export function worksheetOf(kidRec, kidLevel) {
  const list = kidLevel === 'grade1' ? G1_LEVELS : G3_LEVELS, ws = kidRec?.worksheet;
  if (ws) return list.includes(ws.level) ? ws : { ...ws, level: list[0], streak: 0 };   // 부모가 수준(학년)을 바꾼 아이
  const d = kidRec?.drills ?? {};
  const level = kidLevel === 'grade1' ? G1_LEVELS[0] : d.stage === 'muldiv' ? 'muldiv' : OLD[d.addsub?.level] ?? G3_LEVELS[0];
  return { level, streak: 0, perDay: 2, history: [], daily: {}, mul: { level: d.mul?.level ?? MUL_LEVELS[0] }, div: { level: d.div?.level ?? DIV_LEVELS[0] } };
}

const step = (list, cur) => list[Math.min(list.indexOf(cur) + 1, list.length - 1)];
export function afterSheet(ws, { correct, total, ms }, date) {
  const pass = correct >= 9 && ms <= TARGET_MS[ws.level];
  const out = { ...ws, streak: pass ? ws.streak + 1 : 0, history: [...ws.history, { level: ws.level, correct, total, ms, pass, date }].slice(-30) };
  if (out.streak < 3) return out;
  out.streak = 0;
  if (ws.level === 'muldiv') {
    out.mul = { level: step(MUL_LEVELS, ws.mul?.level ?? MUL_LEVELS[0]) };
    out.div = { level: step(DIV_LEVELS, ws.div?.level ?? DIV_LEVELS[0]) };
  } else out.level = step(G3_LEVELS.includes(ws.level) ? G3_LEVELS : G1_LEVELS, ws.level);
  return out;
}

export function setWorksheet(ws, { level, perDay } = {}) {
  const out = { ...ws };
  if (level != null && level !== ws.level) Object.assign(out, { level, streak: 0 });
  if (perDay != null) out.perDay = Math.min(3, Math.max(1, perDay | 0));
  return out;
}

export const sheetsDone = (kidRec, date) => kidRec.worksheet?.daily?.[date] ?? 0;
// 그날 학습지가 끝났는지는 할 일 기록으로 본다(부모가 장수를 낮추거나 '다시 해 볼까?'를 누른 날은 한 장 더 풀어야 끝)
export const sheetDayDone = (kidRec, date, taskId) => !!kidRec.days?.[date]?.tasks?.[taskId]?.done;

// 한 장을 마칠 때마다 저장한다(중간에 나가도 끝낸 장은 남는다). 그날 장수를 채우면 할 일 끝.
export function recordSheet(kidRec, kidLevel, date, taskId, result, at) {
  const ws = afterSheet(worksheetOf(kidRec, kidLevel), result, date);
  ws.daily = { ...ws.daily, [date]: (ws.daily?.[date] ?? 0) + 1 };
  const out = { ...kidRec, worksheet: ws };
  if (ws.daily[date] < ws.perDay) return out;
  const sheets = ws.history.filter(h => h.date === date);
  const sum = k => sheets.reduce((n, h) => n + h[k], 0);
  return doneTask(out, date, taskId, { correct: sum('correct'), total: sum('total'), sheets }, at);
}
