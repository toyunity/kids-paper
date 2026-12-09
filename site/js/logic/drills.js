// 연산 문제 생성기. 같은 seed면 같은 문제가 나온다.
export function makeRng(seed) {           // mulberry32
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const shuffle = (xs, rng) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = int(rng, 0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const MUL_LEVELS = ['2x1', '2x1c', '3x1', '3x1c', '2x2'];
export const DIV_LEVELS = ['fact', 'd2', 'd2r'];

const carries = (a, b) => String(a).split('').some(d => d * b >= 10);

export function mulProblem(level, rng) {
  for (;;) {
    let a, b;
    if (level === '2x2') { a = int(rng, 11, 99); b = int(rng, 11, 99); }
    else { a = level.startsWith('3') ? int(rng, 100, 999) : int(rng, 10, 99); b = int(rng, 2, 9); }
    if (level !== '2x2' && carries(a, b) !== level.endsWith('c')) continue;
    return { a, b, answer: a * b };
  }
}

export function divProblem(level, rng) {
  for (;;) {
    const b = int(rng, 2, 9);
    let q, r = 0;
    if (level === 'fact') q = int(rng, 1, 9);
    else if (level === 'd2') q = int(rng, 10, Math.floor(99 / b));
    else { q = int(rng, 2, Math.floor(98 / b)); r = int(rng, 1, b - 1); }
    const a = b * q + r;
    if (level !== 'fact' && (a < 10 || a > 99)) continue;
    return { a, b, answer: { q, r } };
  }
}

// 세 자리 덧셈·뺄셈 (스펙 6.5): 덧셈 두 단계, 뺄셈 세 단계, 섞기
export const ADDSUB_LEVELS = ['carry1', 'carry2', 'borrow1', 'borrow2', 'zero', 'mix'];
export const ADDSUB_LABEL = { carry1: '받아올림 한 번', carry2: '받아올림 여러 번', borrow1: '받아내림 한 번', borrow2: '받아내림 두 번', zero: '0이 있는 뺄셈', mix: '섞기' };

// 일의 자리부터 올림(내림)을 이어 가며, 올림(내림)이 생긴 자리 수를 센다
export function carryCount(a, b) {
  let c = 0, n = 0;
  for (; a || b; a = Math.floor(a / 10), b = Math.floor(b / 10)) { c = a % 10 + b % 10 + c >= 10 ? 1 : 0; n += c; }
  return n;
}
export function borrowCount(a, b) {
  let c = 0, n = 0;
  for (; a || b; a = Math.floor(a / 10), b = Math.floor(b / 10)) { c = a % 10 - c < b % 10 ? 1 : 0; n += c; }
  return n;
}

const noZero = a => a % 10 && Math.floor(a / 10) % 10;   // 일·십의 자리에 0이 없음
// 0인 자리가 받아내림을 하는지 (130 − 49의 일의 자리, 302 − 158의 십의 자리)
function borrowsAtZero(a, b) {
  for (let c = 0; a; a = Math.floor(a / 10), b = Math.floor(b / 10)) {
    const nb = a % 10 - c < b % 10 ? 1 : 0;
    if (a % 10 === 0 && nb) return true;
    c = nb;
  }
  return false;
}
export function addsubProblem(level, rng) {
  for (;;) {
    const a = int(rng, 100, 999);
    if (level.startsWith('carry')) {
      const b = int(rng, 100, 999), n = carryCount(a, b);
      if (level === 'carry1' ? n !== 1 || a + b > 999 : n < 2) continue;
      return { kind: 'addsub', level, op: '+', a, b, answer: a + b };
    }
    const b = rng() < 0.3 ? int(rng, 10, 99) : int(rng, 100, 999);
    if (b >= a) continue;
    const n = borrowCount(a, b);
    if (level === 'zero' ? !borrowsAtZero(a, b) : !noZero(a) || n !== (level === 'borrow1' ? 1 : 2)) continue;
    return { kind: 'addsub', level, op: '-', a, b, answer: a - b };
  }
}

const ready = history => history.length >= 2 && history.slice(-2).every(x => x >= 0.9);
export function nextLevel(levels, current, history) {
  const i = levels.indexOf(current);
  return ready(history) && i < levels.length - 1 ? levels[i + 1] : current;
}

const timesWeight = s => !s ? 1 : 1 + 3 * Math.min(s.wrong, 3) + (s.lastMs > 3000 ? 2 : 0) + (s.lastOk === false ? 2 : 0);

export function pickTimesFact(stats, rng) {
  const facts = [];
  for (let a = 2; a <= 9; a++) for (let b = 1; b <= 9; b++) facts.push({ a, b, key: `${a}x${b}`, w: timesWeight(stats[`${a}x${b}`]) });
  let x = rng() * facts.reduce((s, f) => s + f.w, 0);
  const f = facts.find(f => (x -= f.w) < 0) ?? facts[facts.length - 1];
  return { a: f.a, b: f.b, key: f.key };
}

export function recordTimes(stats, key, ok, ms) {
  const s = stats[key] ?? { n: 0, wrong: 0 };
  return { ...stats, [key]: { n: s.n + 1, wrong: s.wrong + (ok ? 0 : 1), lastOk: ok, lastMs: ms } };
}

export function isMastered(stats, dan) {
  for (let b = 1; b <= 9; b++) {
    const s = stats[`${dan}x${b}`];
    if (!s || s.lastOk !== true || s.lastMs > 3000) return false;
  }
  return true;
}

// 받침이 있는 숫자 뒤에는 '은/과', 없으면 '는/와' (0 영, 1 일, 3 삼, 6 육, 7 칠, 8 팔, 10 십)
const batchim = n => [0, 1, 3, 6, 7, 8].includes(n % 10);
const eun = n => `${n}${batchim(n) ? '은' : '는'}`;
const gwa = n => `${n}${batchim(n) ? '과' : '와'}`;

export function grade1Problem(kind, rng) {
  if (kind === 'count50') { const n = int(rng, 1, 49); return { kind, prompt: `${n} 바로 다음 수는?`, answer: n + 1 }; }
  if (kind === 'split') { const n = int(rng, 2, 10), a = int(rng, 1, n - 1); return { kind, prompt: `${eun(n)} ${gwa(a)} 몇으로 가를 수 있을까요?`, answer: n - a }; }
  if (kind === 'make10') { const a = int(rng, 1, 9); return { kind, prompt: `${gwa(a)} 몇을 모으면 10이 될까요?`, answer: 10 - a }; }
  if (kind === 'add') { const a = int(rng, 1, 9), b = int(rng, 1, 9); return { kind, prompt: `${a} + ${b} = ?`, answer: a + b }; }
  const a = int(rng, 2, 18), b = int(rng, 1, Math.min(9, a));
  return { kind: 'sub', prompt: `${a} - ${b} = ?`, answer: a - b };
}

const THINGS = ['🍎', '🐟', '⭐', '🚗', '🌷', '🐥'];
const SHAPES = ['동그라미', '세모', '네모'];

export function preschoolProblem(kind, rng) {
  const thing = THINGS[int(rng, 0, THINGS.length - 1)];
  if (kind === 'count') {
    const n = int(rng, 1, 10);
    const choices = shuffle([...new Set([n, Math.max(1, n - 1), Math.min(10, n + 1)])], rng);
    return { kind, prompt: '몇 개일까요?', answer: n, visual: Array(n).fill(thing), choices };
  }
  if (kind === 'moreLess') {
    const a = int(rng, 1, 9); let b; do b = int(rng, 1, 9); while (b === a);
    return { kind, prompt: '어느 쪽이 더 많을까요?', answer: a > b ? 0 : 1, visual: [Array(a).fill(thing), Array(b).fill(thing)], choices: ['왼쪽', '오른쪽'] };
  }
  const i = int(rng, 0, SHAPES.length - 1);
  return { kind: 'shape', prompt: '이 모양의 이름은?', answer: i, visual: SHAPES[i], choices: SHAPES };
}

// 덧셈·뺄셈 '섞기'를 통과하고 구구단 2~9단 별을 다 모으면(또는 부모가 고르면) 곱셈·나눗셈
export const drillStage = drills => (drills.stage === 'muldiv'
  || (drills.addsub?.passed && [2, 3, 4, 5, 6, 7, 8, 9].every(d => isMastered(drills.times?.stats ?? {}, d))) ? 'muldiv' : 'addsub');

// 곱셈·나눗셈으로 한 번 넘어가면 stage로 적어 둔다. 구구단 별은 마지막 답 하나로 꺼질 수 있어서, 적어 두지 않으면 섞기로 되돌아간다.
export const lockStage = drills => (drills.stage !== 'muldiv' && drillStage(drills) === 'muldiv' ? { ...drills, stage: 'muldiv' } : drills);

// 부모 화면 '연산 단계': 지금 단계(덧셈·뺄셈 단계 id 또는 'muldiv')와 바꾸기. 같은 것을 고르면 기록을 그대로 둔다.
export const drillChoice = drills => (drillStage(drills) === 'muldiv' ? 'muldiv' : drills.addsub?.level ?? ADDSUB_LEVELS[0]);
export function setDrillStage(drills, choice) {
  if (choice === drillChoice(drills)) return drills;
  if (choice === 'muldiv') return { ...drills, stage: 'muldiv' };
  const { stage, ...rest } = drills;
  return { ...rest, addsub: { level: choice, history: [] } };
}

export function sessionPlan(kidLevel, drillsRec, rng) {
  if (kidLevel === 'grade3' && drillStage(drillsRec) === 'addsub') {
    const level = drillsRec.addsub?.level ?? ADDSUB_LEVELS[0];
    if (level !== 'mix') return Array.from({ length: 10 }, () => addsubProblem(level, rng));
    return shuffle(ADDSUB_LEVELS.slice(0, 5).flatMap(lv => [addsubProblem(lv, rng), addsubProblem(lv, rng)]), rng);
  }
  if (kidLevel === 'grade3') {
    const mul = Array.from({ length: 10 }, () => ({ kind: 'mul', ...mulProblem(drillsRec.mul?.level ?? MUL_LEVELS[0], rng) }));
    const div = Array.from({ length: 5 }, () => ({ kind: 'div', ...divProblem(drillsRec.div?.level ?? DIV_LEVELS[0], rng) }));
    return [...mul, ...div];
  }
  if (kidLevel === 'grade1') return shuffle(['count50', 'split', 'make10', 'add', 'sub'].flatMap(k => [grade1Problem(k, rng), grade1Problem(k, rng)]), rng);
  const kinds = ['count', 'count', 'count', 'count', 'count', 'count', 'moreLess', 'moreLess', 'shape', 'shape'];
  return shuffle(kinds.map(k => preschoolProblem(k, rng)), rng);
}

// 한 회의 정답률을 기록하고, 두 회 연속 90% 이상이면 다음 단계로 올린다(올라가면 기록을 새로 시작).
// 마지막 단계에서 그 조건이 되면 passed를 단다. 한 번 단 표시는 남는다.
const LEVELS_OF = { mul: MUL_LEVELS, div: DIV_LEVELS, addsub: ADDSUB_LEVELS };
export function updateLevels(drillsRec, rates) {
  const out = { ...drillsRec };
  for (const [key, rate] of Object.entries(rates)) {
    const cur = drillsRec[key] ?? {};
    const history = [...(cur.history ?? []), rate];
    if (!LEVELS_OF[key]) { out[key] = { ...cur, history }; continue; }
    const level = cur.level ?? LEVELS_OF[key][0];
    const next = nextLevel(LEVELS_OF[key], level, history);
    out[key] = { ...cur, level: next, history: next === level ? history : [] };
    if (next === level && ready(history)) out[key].passed = true;
  }
  return out;
}
