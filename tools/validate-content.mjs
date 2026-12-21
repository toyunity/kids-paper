// 신문 파일 검사기. 사람이 보기 전에 자동으로 나가므로, 하나라도 틀리면 내보내지 않는다(스펙 4.3).
// 직접 실행하면 site/content/ 아래 모든 파일(신문·교과 문제·도서·책장)과 tools/curriculum.json을 검사한다: node tools/validate-content.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SECTION_OF_DAY } from '../site/js/logic/content.js';
import { STUDY_MIX, studyMixFor, mondayOf } from '../site/js/logic/study.js';
import { layoutCrossword } from '../site/js/logic/crossword.js';
import { weekday, addDays } from '../site/js/logic/dates.js';
import { LEVELS } from '../site/js/logic/state.js';
import { carryCount, borrowCount } from '../site/js/logic/drills.js';
import { columnSteps } from '../site/js/ui/figs.js';

export const BANNED = ['살해', '살인', '사망자', '시신', '폭행', '총격', '전쟁', '테러', '자살', '성범죄', '마약', '학대', '납치'];
const SECTIONS = ['뉴스', '속담', '책', '위인', '과학', '마음돌봄'];
const BOOK_KINDS = ['그림책', '동화', '위인전', '수필', '시', '지식책'];
const PAGE_MAX = { grade3: 300, grade1: 80, preschool: 40 };   // 책장 한 쪽 글자 수 상한 (2단계 4.8)
const RULES = {
  grade3: { quiz: [4, 4], acts: [2, 2], chars: [900, 1200], kinds: { fact: 2, word: 1, think: 1 } },   // 실물 신문 수준 (2단계 4.10)
  grade1: { quiz: [2, 2], acts: [1, 1], sentences: [3, 5] },
  preschool: { quiz: [1, 2], acts: [1, 1], sentences: [2, 3] },
};

const str = v => typeof v === 'string' && v.trim().length > 0;
const sentences = body => body.split(/(?<=[.!?])\s+/).filter(s => s.trim()).length;
const inRange = (n, [lo, hi]) => n >= lo && n <= hi;
const https = v => typeof v === 'string' && /^https:\/\/\S+$/.test(v);
const banned = (v, at, errs) => { const texts = []; walkText(v, at, texts); for (const [p, t] of texts) for (const b of BANNED) if (t.includes(b)) errs.push(`금지 낱말: ${b} (${p})`); };

// 사진: 위키미디어 공용만 (2단계 4.6)
export function checkImage(img, at, errs) {
  const host = u => { try { return new URL(u).protocol === 'https:' && new URL(u).host; } catch { return null; } };
  if (host(img?.src) !== 'upload.wikimedia.org' || host(img?.page) !== 'commons.wikimedia.org' || !str(img?.credit)) errs.push(`${at}: src는 upload.wikimedia.org, page는 commons.wikimedia.org, credit이 필요`);
  else if (/[<>]|지은이|라이선스/.test(img.credit)) errs.push(`${at}.credit: 자리표시 그대로임 — 사진 페이지의 실제 지은이와 라이선스를 써야 함`);
}

// 계산식: 숫자와 + - × ÷ * / ( ) . 만. 계산이 안 되거나 끝없는 수면 null.
export function evalCheck(expr) {
  if (typeof expr !== 'string' || !/^[\d\s+\-×÷*/().]+$/.test(expr) || /\*\*|\/\/|\/\*/.test(expr)) return null;
  try {
    const v = Function(`"use strict"; return (${expr.replace(/×/g, '*').replace(/÷/g, '/')});`)();
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch { return null; }
}

// 보기 글에서 값 읽기. 시간·시각은 가장 작은 단위(분·초)로, 겹친 길이(km m, m cm, cm mm)는 작은 단위로, 분수·대분수는 소수로.
export function answerValue(text) {
  const t = String(text ?? '').replace(/(\d),(?=\d{3})/g, '$1');
  let m;
  if ((m = t.match(/(\d+)시간?\s*(\d+)분\s*(\d+)초/))) return (+m[1] * 60 + +m[2]) * 60 + +m[3];
  if ((m = t.match(/(\d+)시간?\s*(\d+)분/))) return +m[1] * 60 + +m[2];
  if ((m = t.match(/(\d+)분\s*(\d+)초/))) return +m[1] * 60 + +m[2];
  if ((m = t.match(/(\d+)시간/))) return +m[1] * 60;
  if ((m = t.match(/(\d+)(분|초)/))) return +m[1];
  if ((m = t.match(/(\d+)\s*km\s*(\d+)\s*m(?!m)/))) return +m[1] * 1000 + +m[2];
  if ((m = t.match(/(\d+)\s*m\s*(\d+)\s*cm/))) return +m[1] * 100 + +m[2];
  if ((m = t.match(/(\d+)\s*cm\s*(\d+)\s*mm/))) return +m[1] * 10 + +m[2];
  if ((m = t.match(/(\d+)\s*[과와]\s*(\d+)\/(\d+)/))) return +m[1] + m[2] / m[3];
  if ((m = t.match(/(\d+)\/(\d+)/))) return m[1] / m[2];
  if ((m = t.match(/\d+(\.\d+)?/))) return +m[0];
  return null;
}

function checkQuiz(q, body, at, errs) {
  if (!str(q?.q)) errs.push(`${at}.q: 질문이 없음`);
  if (q?.type === 'ox') {
    if (typeof q.answer !== 'boolean') errs.push(`${at}.answer: true/false여야 함`);
  } else if (q?.type === 'choice' || q?.type === 'pick') {
    if (!Array.isArray(q.options) || q.options.length < 2) errs.push(`${at}.options: 2개 이상 필요`);
    else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) errs.push(`${at}.answer: options 범위 밖`);
  } else errs.push(`${at}.type: 알 수 없는 종류 ${q?.type}`);
  if (q?.type !== 'pick' && !(str(q?.evidence) && body.includes(q.evidence))) errs.push(`${at}.evidence: 본문에 그대로 없음`);
}

const ACT = {
  write: a => str(a.prompt),
  trace: a => str(a.text),
  opinion: a => str(a.prompt) && Array.isArray(a.sides) && a.sides.length === 2,
  imagine: a => str(a.prompt) && Array.isArray(a.items) && a.items.length > 0,
  draw: a => str(a.prompt) && [1, 2, 3].includes(a.panels),
  balance: a => Array.isArray(a.pairs) && a.pairs.length > 0 && a.pairs.every(p => Array.isArray(p) && p.length === 2),
  pick: a => str(a.q) && Array.isArray(a.options) && Number.isInteger(a.answer) && a.answer >= 0 && a.answer < a.options.length,
  crossword: a => Array.isArray(a.words) && a.words.length > 0 && a.words.every(w => str(w?.answer) && str(w?.clue)),
  hanja: a => str(a.char) && Array.isArray(a.words) && Array.isArray(a.answer) && Array.isArray(a.notes),
};

// 신문 뒷면 재미 활동 규칙 (재미 활동 스펙 3.1): 이 날짜부터의 신문과 비축분에만. 그 전 신문은 예전 규칙.
export const FUN_FROM = '2026-12-14';
export const WRITING = ['write', 'opinion', 'imagine'];
const LONG_ASK = ['세 문장', '네 문장', '두 가지', '세 가지'];
const CROSS_N = { grade3: [3, 5], grade1: [2, 3] };

function checkFun(issue, level, L, at, errs) {
  const acts = Array.isArray(L.activities) ? L.activities : [];
  const writes = acts.filter(a => WRITING.includes(a?.type));
  if (level === 'grade3' && writes.length > 1) errs.push(`${at}.activities: 쓰기 활동(write·opinion·imagine)은 하루 1개까지 (지금 ${writes.length}개)`);
  acts.forEach((a, i) => {
    const ai = `${at}.activities[${i}]`;
    if (WRITING.includes(a?.type)) {
      if (!str(a.example)) errs.push(`${ai}.example: 쓰기에는 예시 답(example)이 있어야 함`);
      for (const p of LONG_ASK) if (String(a.prompt ?? '').includes(p)) errs.push(`${ai}.prompt: '${p}' 같은 긴 쓰기 요구는 안 됨 (한 문장으로)`);
      if (a.type === 'imagine' && a.items?.length !== 1) errs.push(`${ai}.items: imagine은 항목 1개만 (항목마다 쓰기 칸이 생김)`);
    }
    if (a?.type === 'crossword' && ACT.crossword(a)) {
      const n = CROSS_N[level];
      if (!n) errs.push(`${ai}: crossword는 3학년·1학년만`);
      else if (!inRange(a.words.length, n)) errs.push(`${ai}.words: crossword 낱말은 ${n.join('~')}개`);
      const answers = a.words.map(w => w.answer);
      if (answers.some(x => !/^[가-힣]{2,4}$/.test(x)) || new Set(answers).size !== answers.length) errs.push(`${ai}.words: 답은 서로 다른 한글 2~4글자`);
      a.words.forEach((w, j) => { if (w.clue.includes(w.answer)) errs.push(`${ai}.words[${j}].clue: 뜻풀이에 답이 들어 있음`); });
      if (!layoutCrossword(a.words)) errs.push(`${ai}.words: 낱말이 겹치는 글자로 하나로 이어지지 않거나 판이 9×9를 넘음`);
      if (level === 'grade3' && answers.filter(x => L.body.includes(x)).length < 2) errs.push(`${ai}.words: 답 2개 이상이 3학년 본문에 그대로 있어야 함`);
    }
    if (a?.type === 'hanja') {
      if (level !== 'grade3') { errs.push(`${ai}: hanja는 3학년만`); return; }
      if (!ACT.hanja(a)) return;
      const h = (Array.isArray(issue.word?.hanja) ? issue.word.hanja : []).find(x => x?.char === a.char);
      if (!h) errs.push(`${ai}.char: 오늘의 단어 한자(word.hanja)의 글자여야 함`);
      if (!inRange(a.words.length, [4, 6]) || a.words.some(w => !str(w)) || new Set(a.words).size !== a.words.length) errs.push(`${ai}.words: 서로 다른 낱말 4~6개`);
      else if (h && a.words.some(w => !w.includes(h.eum) && !(h.eumBase && w.includes(h.eumBase)))) errs.push(`${ai}.words: 모든 낱말에 음 '${h.eum}'${h.eumBase ? `(또는 '${h.eumBase}')` : ''}이 있어야 함`);
      const ans = a.answer;
      if (!ans.every(k => Number.isInteger(k) && k >= 0 && k < a.words.length) || new Set(ans).size !== ans.length || !inRange(ans.length, [2, 3]) || ans.length >= a.words.length) errs.push(`${ai}.answer: 서로 다른 번호 2~3개, 전부는 안 됨`);
      if (a.notes.length !== a.words.length || a.notes.some(x => !str(x))) errs.push(`${ai}.notes: 낱말마다 한 줄씩 (words와 같은 수)`);
    }
  });
}

// 한 주(월~금) 규칙: 최대는 늘, 최소는 다섯 날이 다 있을 때만. 기준일 전 주는 보지 않는다.
export function validateWeeks(issues) {
  const errs = [], weeks = new Map();
  for (const x of issues) {
    if (!x?.date || x.date < FUN_FROM || weekday(x.date) < 1 || weekday(x.date) > 5) continue;
    const m = mondayOf(x.date);
    weeks.set(m, [...(weeks.get(m) ?? []), x]);
  }
  for (const [m, list] of [...weeks].sort()) {
    const acts = lv => list.flatMap(x => (Array.isArray(x.levels?.[lv]?.activities) ? x.levels[lv].activities : []));
    const count = (lv, f) => acts(lv).filter(f).length;
    const w3 = count('grade3', a => WRITING.includes(a?.type)), w1 = count('grade1', a => WRITING.includes(a?.type));
    if (w3 > 3) errs.push(`week ${m}: 3학년 쓰기는 한 주 3개까지 (지금 ${w3}개)`);
    if (w1 > 2) errs.push(`week ${m}: 1학년 쓰기는 한 주 2개까지 (지금 ${w1}개)`);
    if (new Set(list.map(x => x.date)).size < 5) continue;
    if (w3 < 2) errs.push(`week ${m}: 3학년 쓰기는 한 주 2개 이상 (지금 ${w3}개)`);
    if (count('grade3', a => a?.type === 'crossword') < 1) errs.push(`week ${m}: 3학년 crossword가 한 주에 1개 이상 있어야 함`);
    // 한자 찾기는 한자어 단어(word.hanja) 날에만 낼 수 있다. 그런 날이 없는 주는 요구하지 않는다(한 주가 통째로 비축분이 되지 않게).
    const hanjaDay = list.some(x => Array.isArray(x.word?.hanja) && x.word.hanja.length);
    if (hanjaDay && count('grade3', a => a?.type === 'hanja') < 1) errs.push(`week ${m}: 3학년 hanja가 한 주에 1개 이상 있어야 함 (한자어 단어인 날에 넣기)`);
  }
  return errs;
}

function walkText(v, at, out) {
  if (typeof v === 'string') out.push([at, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => walkText(x, `${at}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkText(x, at ? `${at}.${k}` : k, out);
}

export function validateIssue(issue, { bookIds = new Set(), spare = false } = {}) {
  const fun = spare || (typeof issue?.date === 'string' && issue.date >= FUN_FROM);
  const errs = [];
  if (!SECTIONS.includes(issue.section)) errs.push(`section: ${issue.section}은 없는 분야`);
  const daySections = issue.date && SECTION_OF_DAY[weekday(issue.date)];
  if (issue.date && !daySections?.includes(issue.section)) errs.push(`section: ${issue.date}은 ${daySections?.join('·') ?? '쉬는 날'} 날`);
  if (issue.section === '책' && !bookIds.has(issue.book)) errs.push(`book: 책 신문은 books.json에 있는 책 id가 필요 (${issue.book})`);
  if (issue.image != null) checkImage(issue.image, 'image', errs);
  if (!str(issue.title)) errs.push('title: 없음');
  if (!str(issue.emoji)) errs.push('emoji: 없음');
  if (issue.video != null && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(issue.video)) errs.push('video: youtube 주소가 아님');
  const w = issue.word ?? {};
  for (const k of ['term', 'meaning', 'example', 'exampleEasy']) if (!str(w[k])) errs.push(`word.${k}: 없음`);
  if (w.hanja != null) {   // 한자어면 글자마다 { char: 한자 한 자, hun: 뜻, eum: 이 단어에서의 음, eumBase?: 두음법칙 전 음 }
    const h = Array.isArray(w.hanja) ? w.hanja : [];
    const syl = s => typeof s === 'string' && /^[가-힣]$/.test(s);
    const okEach = h.length > 0 && h.every(x => /^\p{Script=Han}$/u.test(x?.char ?? '') && str(x.hun) && syl(x.eum) && (x.eumBase == null || syl(x.eumBase)));
    if (!okEach) errs.push('word.hanja: 글자마다 char(한자 한 자), hun(뜻), eum(음 한 글자)이 필요');
    else if (h.map(x => x.eum).join('') !== w.term) errs.push(`word.hanja: 음을 이으면 '${h.map(x => x.eum).join('')}'인데 단어는 '${w.term}'`);
  }
  for (const [level, rule] of Object.entries(RULES)) {
    const L = issue.levels?.[level], at = `levels.${level}`;
    if (!L) { errs.push(`${at}: 없음`); continue; }
    if (!str(L.body)) { errs.push(`${at}.body: 없음`); continue; }
    if (rule.chars && !inRange(L.body.length, rule.chars)) errs.push(`${at}.body: ${rule.chars.join('~')}자여야 함 (지금 ${L.body.length}자)`);
    if (rule.sentences && !inRange(sentences(L.body), rule.sentences)) errs.push(`${at}.body: ${rule.sentences.join('~')}문장이어야 함 (지금 ${sentences(L.body)}문장)`);
    const quiz = Array.isArray(L.quiz) ? L.quiz : [], acts = Array.isArray(L.activities) ? L.activities : [];
    if (!inRange(quiz.length, rule.quiz)) errs.push(`${at}.quiz: ${rule.quiz.join('~')}개여야 함`);
    quiz.forEach((q, i) => checkQuiz(q, L.body, `${at}.quiz[${i}]`, errs));
    if (level === 'preschool' && quiz.some(q => q.type !== 'pick')) errs.push(`${at}.quiz: 유아는 모두 pick`);
    if (!inRange(acts.length, rule.acts)) errs.push(`${at}.activities: ${rule.acts.join('~')}개여야 함`);
    acts.forEach((a, i) => { if (!ACT[a?.type]?.(a)) errs.push(`${at}.activities[${i}]: 형식이 맞지 않음 (${a?.type})`); });
    if (level === 'preschool' && acts.some(a => !['draw', 'pick', 'write'].includes(a.type))) errs.push(`${at}.activities: 유아는 draw, pick, write만`);
    if (fun && level !== 'preschool') checkFun(issue, level, L, at, errs);
    if (rule.kinds) {
      const n = k => quiz.filter(q => q?.kind === k).length;
      if (Object.entries(rule.kinds).some(([k, c]) => n(k) !== c) || quiz.some(q => !(q?.kind in rule.kinds))) errs.push(`${at}.quiz: kind는 fact 2, word 1, think 1이어야 함`);
      if (!fun && !acts.some(a => a?.type === 'write' || a?.type === 'opinion')) errs.push(`${at}.activities: write나 opinion이 하나 이상 있어야 함`);
    }
  }
  if (w.term && !issue.levels?.grade3?.body?.includes(w.term)) errs.push('word.term: 3학년 본문에 없음');
  if (!Array.isArray(issue.parentTalk) || !issue.parentTalk.some(str)) errs.push('parentTalk: 1개 이상 필요');
  const sources = Array.isArray(issue.sources) ? issue.sources : [];
  if (issue.section === '뉴스' && !sources.some(s => /^https:\/\/\S+$/.test(s))) errs.push('sources: 뉴스는 https 출처가 필요');
  const texts = [];
  walkText({ title: issue.title, word: issue.word, levels: issue.levels, parentTalk: issue.parentTalk }, '', texts);
  for (const [at, t] of texts) for (const b of BANNED) if (t.includes(b)) errs.push(`금지 낱말: ${b} (${at})`);
  return errs;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// 그림 교과 문제(그림 학습지 스펙 8.3·8.4): 이 주부터 과목마다 첫 문제에 그림, 하루 80%는 경고만
export const PICTURE_FROM = '2026-12-28';
export const hasPicture = (q, level) => !!q?.image || !!q?.optionImages?.length || (level === 'grade1' && q?.subject === '수학' && !!q?.things);
export function problemWarnings(file, name) {
  if (!(name >= PICTURE_FROM)) return [];
  return Object.entries(file?.levels ?? {}).flatMap(([level, days]) => Object.entries(days ?? {}).flatMap(([date, items]) => {
    const list = Array.isArray(items) ? items : [], n = list.filter(q => hasPicture(q, level)).length;
    return list.length && n / list.length < 0.8 ? [`${level}.${date}: 그림 문제 ${n}/${list.length} (80% 아래)`] : [];
  }));
}

// 교과 문제 한 주: { week, levels: { grade3: { <날짜>: [문제] }, grade1: {...} } } (2단계 4.4)
export function validateProblems(file, curriculum, name) {
  const errs = [];
  if (file?.week !== name) errs.push(`week: 파일 이름(${name})과 같아야 함`);
  const plan = (Array.isArray(curriculum?.weeks) ? curriculum.weeks : []).find(w => w.monday === name);
  if (!plan) return [...errs, `weeks: 교육과정 계획에 ${name} 주가 없음`];
  const weekdays = [0, 1, 2, 3, 4].map(n => addDays(name, n));
  for (const [level, mix] of Object.entries(studyMixFor(name, curriculum))) {
    const days = file?.levels?.[level];
    if (!days || typeof days !== 'object') { errs.push(`levels.${level}: 없음`); continue; }
    for (const [date, items] of Object.entries(days)) {
      const at = `levels.${level}.${date}`;
      if (!weekdays.includes(date)) { errs.push(`${at}: 그 주 평일(월~금)이 아님`); continue; }
      const list = Array.isArray(items) ? items : [];
      for (const [sub, n] of Object.entries(mix)) {
        const got = list.filter(q => q?.subject === sub).length;
        if (got !== n) errs.push(`${at}: ${sub} ${n}문제여야 함 (지금 ${got})`);
      }
      list.forEach((q, i) => {
        const qa = `${at}[${i}]`;
        if (!(q?.subject in mix)) return void errs.push(`${qa}.subject: ${q?.subject}은 ${level} 과목이 아님`);
        if (q.unit !== plan[level]?.[q.subject]) errs.push(`${qa}.unit: 이번 주 ${q.subject} 단원은 ${plan[level]?.[q.subject]}`);
        if (!str(q.q)) errs.push(`${qa}.q: 질문이 없음`);
        if (!str(q.explain)) errs.push(`${qa}.explain: 풀이가 없음`);
        if (q.type === 'ox') { if (typeof q.answer !== 'boolean') errs.push(`${qa}.answer: true/false여야 함`); }
        else if (q.type === 'choice') {
          if (!Array.isArray(q.options) || q.options.length < 2 || !q.options.every(str)) errs.push(`${qa}.options: 2개 이상 필요`);
          else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) errs.push(`${qa}.answer: options 범위 밖`);
        } else errs.push(`${qa}.type: ox나 choice여야 함`);
        if (q.image != null) checkImage(q.image, `${qa}.image`, errs);
        if (q.optionImages != null) {
          if (q.type !== 'choice' || !Array.isArray(q.optionImages) || q.optionImages.length !== q.options?.length) errs.push(`${qa}.optionImages: choice 문제에서 보기 수만큼 사진`);
          else q.optionImages.forEach((img, j) => checkImage(img, `${qa}.optionImages[${j}]`, errs));
        }
        if (q.fill != null && (q.type !== 'choice' || typeof q.fill !== 'string' || q.fill.split('___').length !== 2)) errs.push(`${qa}.fill: choice 문제에서 빈칸 ___이 꼭 하나`);
        if ([q.optionImages, q.fill, q.things].filter(v => v != null).length > 1 || (q.image != null && q.optionImages != null)) errs.push(`${qa}: optionImages·fill·things는 하나만 쓰고, image와 optionImages도 같이 못 씀`);
        if (q.things != null && (level !== 'grade1' || q.subject !== '수학' || !str(q.things?.emoji) || !Number.isInteger(q.things?.n) || q.things.n < 1 || q.things.n > 20)) errs.push(`${qa}.things: 1학년 수학에서만, emoji와 n(1~20)`);
        if (q.check != null) {
          const want = evalCheck(q.check), got = q.type === 'choice' ? answerValue(q.options?.[q.answer]) : null;
          if (want == null || got == null || Math.abs(want - got) > 1e-9) errs.push(`${qa}.check: ${q.check} = ${want}인데 정답 보기는 ${q.options?.[q.answer]}`);
          else if (q.options.some((o, j) => j !== q.answer && (v => v != null && Math.abs(v - got) < 1e-9)(answerValue(o)))) errs.push(`${qa}.options: 정답과 같은 값(${got})인 보기가 또 있어 check로 맞는지 가릴 수 없음 — 보기마다 수를 다르게`);
        }
      });
      if (name >= PICTURE_FROM) for (const sub of Object.keys(mix)) {
        const first = list.find(q => q?.subject === sub);
        if (first && !hasPicture(first, level)) errs.push(`${at}: ${sub} 첫 문제에 그림이 없음`);
      }
    }
  }
  banned(file?.levels, 'levels', errs);
  return errs;
}

// 추천 도서 목록: { books: [...] } (2단계 4.2)
export function validateBooks(data) {
  const errs = [];
  if (!Array.isArray(data?.books)) return ['books: 목록이 없음'];
  const seen = new Set();
  data.books.forEach((b, i) => {
    const at = `books[${i}](${b?.id})`;
    if (!str(b?.id) || seen.has(b.id)) errs.push(`${at}.id: 없거나 겹침`);
    seen.add(b?.id);
    for (const k of ['title', 'author', 'summary']) if (!str(b?.[k])) errs.push(`${at}.${k}: 없음`);
    if (!Array.isArray(b?.levels) || !b.levels.length || !b.levels.every(l => LEVELS.includes(l))) errs.push(`${at}.levels: ${LEVELS.join('/')} 중에서`);
    if (!BOOK_KINDS.includes(b?.kind)) errs.push(`${at}.kind: ${BOOK_KINDS.join('/')} 중 하나`);
    if (b?.textbook != null && !str(b.textbook)) errs.push(`${at}.textbook: 글이거나 null`);
    if (!Array.isArray(b?.questions) || b.questions.length !== 2 || !b.questions.every(str)) errs.push(`${at}.questions: 2개 필요`);
    if (!https(b?.source)) errs.push(`${at}.source: 책이 실재함을 확인한 https 주소가 필요`);
    if (b?.library != null && !str(b.library)) errs.push(`${at}.library: 책장 id여야 함`);
  });
  banned(data.books, 'books', errs);
  return errs;
}

// 책장 책 한 권 (2단계 4.8). 쪽 글자 수는 책이 맞춘 학년 가운데 가장 낮은 학년 기준.
export function validateLibraryBook(book) {
  const errs = [];
  for (const k of ['id', 'title', 'author', 'kind']) if (!str(book?.[k])) errs.push(`${k}: 없음`);
  const levels = Array.isArray(book?.levels) && book.levels.length && book.levels.every(l => LEVELS.includes(l)) ? book.levels : null;
  if (!levels) errs.push(`levels: ${LEVELS.join('/')} 중에서`);
  const sources = Array.isArray(book?.sources) ? book.sources : null;
  if (!sources || !sources.every(https)) errs.push('sources: https 주소 목록이어야 함');
  else if (book.kind === '위인전' && sources.length < 2) errs.push('sources: 위인전은 사실을 확인한 출처가 2개 이상 필요');
  const max = Math.min(...(levels ?? LEVELS).map(l => PAGE_MAX[l]));
  const chapters = Array.isArray(book?.chapters) ? book.chapters : [];
  if (!chapters.length) errs.push('chapters: 장이 하나 이상 필요');
  chapters.forEach((c, ci) => {
    if (!str(c?.title)) errs.push(`chapters[${ci}].title: 없음`);
    const pages = Array.isArray(c?.pages) ? c.pages : [];
    if (!pages.length) errs.push(`chapters[${ci}].pages: 쪽이 하나 이상 필요`);
    pages.forEach((p, pi) => {
      const at = `chapters[${ci}].pages[${pi}]`;
      if (!str(p?.text)) errs.push(`${at}.text: 없음`);
      else if (p.text.length > max) errs.push(`${at}.text: 한 쪽은 ${max}자까지 (지금 ${p.text.length}자)`);
      if (p?.image != null) checkImage(p.image, `${at}.image`, errs);
    });
  });
  banned({ title: book?.title, chapters }, '', errs);
  return errs;
}

export const pageCount = book => (book?.chapters ?? []).reduce((n, c) => n + (c?.pages?.length ?? 0), 0);

// 교육과정 계획 tools/curriculum.json (2단계 4.1)
export function validateCurriculum(cur) {
  const errs = [], ids = new Set(), unitsOf = {};
  for (const [level, mix] of Object.entries(STUDY_MIX)) for (const sub of Object.keys(mix)) {
    const s = cur?.levels?.[level]?.[sub], at = `levels.${level}.${sub}`;
    if (!s) { errs.push(`${at}: 없음`); continue; }
    if (!Array.isArray(s.sources) || s.sources.filter(https).length < 2) errs.push(`${at}.sources: https 출처가 2개 이상 필요`);
    const units = Array.isArray(s.units) ? s.units : [];
    if (!units.length) errs.push(`${at}.units: 없음`);
    unitsOf[`${level}.${sub}`] = new Set(units.map(u => u?.id));
    units.forEach((u, i) => {
      if (!str(u?.id) || ids.has(u.id)) errs.push(`${at}.units[${i}].id: 없거나 겹침 (${u?.id})`);
      ids.add(u?.id);
      if (!str(u?.title)) errs.push(`${at}.units[${i}].title: 없음`);
      if (!Array.isArray(u?.concepts) || !u.concepts.length || !u.concepts.every(str)) errs.push(`${at}.units[${i}].concepts: 하나 이상 필요`);
    });
  }
  const weeks = Array.isArray(cur?.weeks) ? cur.weeks : [];
  if (!weeks.length) errs.push('weeks: 없음');
  if (cur?.mathLessonsFrom != null && !(DATE.test(cur.mathLessonsFrom) && weekday(cur.mathLessonsFrom) === 1)) errs.push(`mathLessonsFrom: 월요일 날짜여야 함 (${cur.mathLessonsFrom})`);
  weeks.forEach((w, i) => {
    if (!DATE.test(w?.monday ?? '') || weekday(w.monday) !== 1) errs.push(`weeks[${i}].monday: 월요일 날짜여야 함 (${w?.monday})`);
    if (i && !(w?.monday > weeks[i - 1]?.monday)) errs.push(`weeks[${i}].monday: 날짜 차례가 맞지 않음`);
    for (const [level, mix] of Object.entries(STUDY_MIX)) for (const sub of Object.keys(mix))
      if (!unitsOf[`${level}.${sub}`]?.has(w?.[level]?.[sub])) errs.push(`weeks[${i}].${level}.${sub}: ${w?.[level]?.[sub]}은 단원 목록에 없음`);
  });
  return errs;
}

// 수학 수업 (스펙 math-lessons): 사람이 쓴 수업 파일의 수는 전부 다시 계산해서 맞춘다.
const FIG_FRAMES = {
  blocks: ['show', 'ones', 'tens', 'hundreds', 'carry-ones', 'carry-tens', 'borrow-tens', 'borrow-hundreds', 'result'],
  vertical: ['show', 'ones', 'tens', 'hundreds', 'result'],
};
const PLACE = { ones: 0, tens: 1, hundreds: 2 };
const SIMPLE = /^(\d+) ([+\-×÷]) (\d+)$/;   // 수 연산 수 (한 번 계산)
const numsIn = s => (String(s ?? '').match(/\d+/g) ?? []).map(Number);
const sameList = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
// 칸 ② 에서 아이는 text의 숫자 덩어리(\d+)만 누를 수 있다. known의 각 수가 그런 덩어리와 하나씩 일치해야 한다(중복도 센다).
const hasTokens = (known, text) => { const left = String(text).match(/\d+/g) ?? []; return known.every(n => { const i = left.indexOf(String(n)); return i >= 0 && left.splice(i, 1); }); };

// 그림 속 수: b가 있으면 [a, b]와 op가 소유자(카드·문제)의 check와 같아야 함
function checkFig(fig, check, at, errs) {
  const frames = fig?.frames ?? ['show'];
  if (!FIG_FRAMES[fig?.fig]) return void errs.push(`${at}.fig: blocks나 vertical이어야 함`);
  if (!Number.isInteger(fig.a)) errs.push(`${at}.a: 정수여야 함`);
  if (!Array.isArray(frames) || frames.some(f => !FIG_FRAMES[fig.fig].includes(f))) errs.push(`${at}.frames: ${fig.fig}에 없는 이름 (${[].concat(frames)})`);
  else {
    // 받아올림·받아내림 단계는 그 셈에 실제로 있을 때만: [자리 번호, 볼 값]
    const MOVE = { 'carry-ones': [0, 'carryOut'], 'carry-tens': [1, 'carryOut'], 'borrow-tens': [0, 'borrowOut'], 'borrow-hundreds': [1, 'borrowOut'] };
    const places = Number.isInteger(fig.a) && Number.isInteger(fig.b) ? columnSteps(fig.a, fig.b, fig.op).places : [];
    frames.forEach((f, i) => {
      if (frames.indexOf(f) !== i) errs.push(`${at}.frames: ${f}가 두 번 있음`);
      if (f.startsWith('carry-') && fig.op !== '+') errs.push(`${at}.frames: ${f}는 op가 +일 때만`);
      else if (f.startsWith('borrow-') && fig.op !== '-') errs.push(`${at}.frames: ${f}는 op가 -일 때만`);
      else if (MOVE[f] && !places[MOVE[f][0]]?.[MOVE[f][1]]) errs.push(`${at}.frames: ${fig.a} ${fig.op} ${fig.b ?? '?'}에는 ${f}가 없음`);
    });
    // 십의 자리가 0이면 figs.js의 borrow-tens가 백까지 같이 푼다: 뒤에 borrow-hundreds가 또 오면 백을 두 번 푼다
    if (Math.floor(fig.a / 10) % 10 === 0 && frames.indexOf('borrow-tens') >= 0 && frames.indexOf('borrow-tens') < frames.indexOf('borrow-hundreds')) errs.push(`${at}.frames: 십의 자리가 0이면 borrow-hundreds가 borrow-tens보다 먼저`);
  }
  if (fig.b == null) return;
  const m = SIMPLE.exec(check ?? '');
  if (!(fig.op === '+' || fig.op === '-')) errs.push(`${at}.op: b가 있으면 +나 -`);
  else if (!m) errs.push(`${at}: fig에 b가 있으면 같은 곳에 '수 연산 수' 꼴 check가 필요`);
  else if (+m[1] !== fig.a || +m[3] !== fig.b || m[2] !== fig.op) errs.push(`${at}: fig(${fig.a} ${fig.op} ${fig.b})가 check(${check})와 다름`);
}

// 풀이 단계: check가 value가 되고, value는 그 자리의 답 숫자(마지막 단계는 남은 윗자리 전체)
function checkSteps(steps, answer, at, errs) {
  steps.forEach((s, j) => {
    const sa = `${at}.steps[${j}]`, i = PLACE[s?.frame];
    if (!str(s?.say) || s.say.length > 100) errs.push(`${sa}.say: 100자 이하여야 함`);
    if (i == null) return void errs.push(`${sa}.frame: ones/tens/hundreds 중 하나`);
    if (evalCheck(s.check) !== s.value) errs.push(`${sa}.check: ${s.check} = ${evalCheck(s.check)}인데 value는 ${s.value}`);
    const want = j === steps.length - 1 ? Math.floor(answer / 10 ** i) : Math.floor(answer / 10 ** i) % 10;
    if (s.value !== want) errs.push(`${sa}.value: ${s.frame} 자리 답은 ${want}인데 ${s.value}`);
  });
}

export function validateLesson(L, { units }) {
  const errs = [];
  let words = 0;
  const kind = (arr, at, [lo, hi], unit) => Array.isArray(arr) && arr.length >= lo && arr.length <= hi || (errs.push(`${at}: ${lo === hi ? lo : `${lo}~${hi}`}${unit}여야 함`), false);

  const item = (it, at, numWordOnly) => {
    const t = it?.type;
    if (numWordOnly && t !== 'num' && t !== 'word') return void errs.push(`${at}.type: 확인 문제는 num·word만 (${t})`);
    if (!str(it?.explain)) errs.push(`${at}.explain: 풀이가 없음`);
    if (t === 'ox') return void (typeof it.answer !== 'boolean' && errs.push(`${at}.answer: true/false여야 함`), !str(it.q) && errs.push(`${at}.q: 없음`));
    if (t === 'choice') {
      if (!str(it.q)) errs.push(`${at}.q: 없음`);
      if (!Array.isArray(it.options) || it.options.length < 2 || !it.options.every(str)) errs.push(`${at}.options: 2개 이상 필요`);
      else if (!Number.isInteger(it.answer) || it.answer < 0 || it.answer >= it.options.length) errs.push(`${at}.answer: options 범위 밖`);
      return;
    }
    if (t !== 'num' && t !== 'word') return void errs.push(`${at}.type: 알 수 없는 종류 ${t}`);
    const ops = numsIn(it.check), m = SIMPLE.exec(it.check ?? '');
    if (evalCheck(it.check) == null) errs.push(`${at}.check: 계산할 수 없음 (${it.check})`);
    else if (evalCheck(it.check) !== it.answer) errs.push(`${at}.answer: ${it.check} = ${evalCheck(it.check)}인데 ${it.answer}`);
    if (it.round != null) {
      if (it.round !== 100) errs.push(`${at}.round: 100만 쓸 수 있음`);
      const r = numsIn(t === 'num' ? it.q : it.text).map(n => Math.round(n / 100) * 100);
      if (!sameList(r, ops)) errs.push(`${at}.round: ${t === 'num' ? 'q' : 'text'}의 수를 몇백으로 어림하면 [${r}]인데 check는 [${ops}]`);
    }
    if (t === 'num') {
      if (!['vertical', 'row'].includes(it.layout)) errs.push(`${at}.layout: vertical이나 row`);
      if (it.layout === 'vertical' && !/^\d+ [+-] \d+$/.test(it.check ?? '')) errs.push(`${at}.check: 세로셈은 '수 + 수'나 '수 - 수' 꼴`);
      if (it.q != null && !str(it.q)) errs.push(`${at}.q: 글이어야 함`);
      if (it.fig) checkFig(it.fig, it.check, `${at}.fig`, errs);
      if (it.steps != null) Array.isArray(it.steps) ? checkSteps(it.steps, it.answer, at, errs) : errs.push(`${at}.steps: 목록이어야 함`);
    } else {
      words++;
      // ponytail: 서술형은 지금 계산 한 번만. 뒤 단원에서 두 번 계산 문제가 필요하면 여기를 푼다.
      if (!m) errs.push(`${at}.check: 서술형은 '수 연산 수' 한 번 계산만 (${it.check})`);
      else if (it.op !== m[2]) errs.push(`${at}.op: ${it.op}인데 check는 ${m[2]}`);
      const known = Array.isArray(it.known) ? it.known : [];
      if (it.round == null && !(m && sameList(known, [+m[1], +m[3]]))) errs.push(`${at}.known: check의 두 수 [${ops}]와 같은 차례여야 함`);
      if (known.length !== 2 || !hasTokens(known, it.text)) errs.push(`${at}.known: 두 수가 text에 따로 떨어진 수로 있어야 함`);
      if (!str(it.text) || !str(it.ask) || !it.text.includes(it.ask)) errs.push(`${at}.ask: text에 그대로 있어야 함`);
      if (!str(it.text) || !Array.isArray(it.decoys) || it.decoys.length !== 2 || !it.decoys.every(d => str(d) && it.text.includes(d))) errs.push(`${at}.decoys: text에 있는 구절 2개`);
      if (!str(it.unit) || !Array.isArray(it.unitDecoys) || it.unitDecoys.length !== 2 || it.unitDecoys.some(u => !str(u) || u === it.unit)) errs.push(`${at}.unitDecoys: unit과 다른 단위 2개`);
      if (!str(it.model)) errs.push(`${at}.model: 없음`);
      const blanks = [...String(it.frame ?? '').matchAll(/\{(\d+)\}/g)].map(b => +b[1]);
      const okBlank = new Set([...known, ...ops, it.answer]);
      if (blanks.some(n => !okBlank.has(n))) errs.push(`${at}.frame: 빈칸 ${blanks.filter(n => !okBlank.has(n))}은 known·피연산자·답이 아님`);
      if (!blanks.includes(it.answer)) errs.push(`${at}.frame: 답(${it.answer}) 칸이 없음`);
    }
    // 받아올림·받아내림 범위: 어림이 아닌 a + b, a - b에만
    if (m && it.round == null && (m[2] === '+' || m[2] === '-')) {
      const [name, n] = m[2] === '+' ? ['carries', carryCount(+m[1], +m[3])] : ['borrows', borrowCount(+m[1], +m[3])];
      if (L[name] && !inRange(n, L[name])) errs.push(`${at}.check: ${it.check}은 ${n}번인데 ${name}는 [${L[name]}]`);
    }
  };

  for (const k of ['id', 'title', 'goal']) if (!str(L?.[k])) errs.push(`${k}: 없음`);
  if (!units?.has(L?.unit)) errs.push(`unit: ${L?.unit}은 3학년 수학 단원이 아님`);
  for (const k of ['carries', 'borrows']) if (L?.[k] != null && !(Array.isArray(L[k]) && L[k].length === 2 && L[k].every(Number.isInteger) && L[k][0] <= L[k][1])) errs.push(`${k}: [작은 수, 큰 수]여야 함`);
  if (kind(L?.learn, 'learn', [3, 6], '장')) L.learn.forEach((c, i) => {
    const at = `learn[${i}]`;
    if (!str(c?.say) || c.say.length > 100) errs.push(`${at}.say: 100자 이하여야 함`);
    if (c?.check != null && evalCheck(c.check) == null) errs.push(`${at}.check: 계산할 수 없음 (${c.check})`);
    if (c?.fig) checkFig(c.fig, c.check, `${at}.fig`, errs);
  });
  if (kind(L?.worked, 'worked', [2, 3], '개')) L.worked.forEach((it, i) => item(it, `worked[${i}]`));
  if (kind(L?.practice, 'practice', [5, 5], '문제')) L.practice.forEach((it, i) => item(it, `practice[${i}]`));
  if (Array.isArray(L?.check) && L.check.length === 2) L.check.forEach((set, i) => { if (kind(set, `check[${i}]`, [3, 3], '문제')) set.forEach((it, j) => item(it, `check[${i}][${j}]`, true)); });
  else errs.push('check: 두 벌이어야 함');
  if (!words) errs.push('서술형: word 문제가 하나 이상 있어야 함');
  banned(L, '', errs);
  return errs;
}

// 수업 목록 site/content/lessons/index.json: { math3: [{ unit, title, from, lessons: [{ id, title }] }] }
export function validateLessonIndex(index, curriculum) {
  const errs = [], ids = new Set();
  const unitIds = new Set((curriculum?.levels?.grade3?.수학?.units ?? []).map(u => u?.id));
  if (!Array.isArray(index?.math3)) return ['math3: 단원 목록이 없음'];
  index.math3.forEach((u, i) => {
    const at = `math3[${i}]`;
    if (!unitIds.has(u?.unit)) errs.push(`${at}.unit: ${u?.unit}은 3학년 수학 단원이 아님`);
    const first = (curriculum?.weeks ?? []).find(w => w?.grade3?.수학 === u?.unit)?.monday;
    if (u?.from !== first) errs.push(`${at}.from: ${u?.unit}이 처음 나오는 월요일은 ${first}`);
    if (!str(u?.title)) errs.push(`${at}.title: 없음`);
    (Array.isArray(u?.lessons) ? u.lessons : []).forEach((l, j) => {
      if (!str(l?.id) || ids.has(l.id) || !l.id.startsWith(`${u?.unit}-`)) errs.push(`${at}.lessons[${j}].id: 없거나 겹치거나 '${u?.unit}-'로 시작하지 않음 (${l?.id})`);
      ids.add(l?.id);
      if (!str(l?.title)) errs.push(`${at}.lessons[${j}].title: 없음`);
    });
  });
  return errs;
}

export function validateAll(root = 'site/content', curPath = 'tools/curriculum.json') {
  const errs = [];
  const read = p => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { errs.push(`${p}: JSON을 읽을 수 없음 (${e.message})`); return null; } };
  const list = dir => existsSync(`${root}/${dir}`) ? readdirSync(`${root}/${dir}`).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort() : [];
  const tag = (where, list) => { for (const e of list) errs.push(`${where}: ${e}`); };
  // 아직 만들지 않은 파일(교육과정·도서·책장)은 건너뛴다.
  const cur = existsSync(curPath) ? read(curPath) : null;
  if (cur) tag(curPath, validateCurriculum(cur));
  const books = existsSync(`${root}/books.json`) ? read(`${root}/books.json`) : null;
  if (books) tag('books.json', validateBooks(books));
  const bookIds = new Set((books?.books ?? []).map(b => b?.id));
  const index = read(`${root}/index.json`) ?? { issues: [], spares: [] };
  for (const [key, dir] of [['issues', 'issues'], ['spares', 'spares']]) {
    const files = list(dir), listed = [...(index[key] ?? [])].sort();
    for (const f of files) if (!listed.includes(f)) errs.push(`index.json: ${dir}/${f}.json이 목록에 없음`);
    for (const f of listed) if (!files.includes(f)) errs.push(`index.json: ${f}의 파일이 없음`);
    const seen = [];
    for (const f of files) {
      const issue = read(`${root}/${dir}/${f}.json`);
      if (!issue) continue;
      if (dir === 'issues' && issue.date !== f) errs.push(`${dir}/${f}.json: date가 파일 이름과 다름`);
      tag(`${dir}/${f}.json`, validateIssue(issue, { bookIds, spare: dir === 'spares' }));
      seen.push(issue);
    }
    if (dir === 'issues') tag('issues', validateWeeks(seen));
  }
  for (const f of list('problems')) {
    if (!DATE.test(f)) { errs.push(`problems/${f}.json: 이름은 그 주 월요일 날짜여야 함`); continue; }
    if (!cur) { errs.push(`problems/${f}.json: 교육과정 계획(${curPath})이 없어 검사할 수 없음`); continue; }
    const file = read(`${root}/problems/${f}.json`);
    if (file) tag(`problems/${f}.json`, validateProblems(file, cur, f));
  }
  if (existsSync(`${root}/library/index.json`)) {
    const lib = read(`${root}/library/index.json`);
    const entries = Array.isArray(lib?.books) ? lib.books : [];
    if (!Array.isArray(lib?.books)) errs.push('library/index.json: books 목록이 없음');
    const files = list('library').filter(f => f !== 'index'), ids = entries.map(e => e?.id);
    for (const f of files) if (!ids.includes(f)) errs.push(`library/index.json: library/${f}.json이 목록에 없음`);
    for (const e of entries) {
      if (!files.includes(e?.id)) { errs.push(`library/index.json: ${e?.id}의 파일이 없음`); continue; }
      const book = read(`${root}/library/${e.id}.json`);
      if (!book) continue;
      tag(`library/${e.id}.json`, validateLibraryBook(book));
      for (const k of ['id', 'title', 'author', 'kind']) if (book[k] !== e[k]) errs.push(`library/index.json: ${e.id}의 ${k}가 책 파일과 다름`);
      if (JSON.stringify(book.levels) !== JSON.stringify(e.levels)) errs.push(`library/index.json: ${e.id}의 levels가 책 파일과 다름`);
      if (e.pages !== pageCount(book)) errs.push(`library/index.json: ${e.id}의 pages ${e.pages}, 실제 ${pageCount(book)}쪽`);
    }
    for (const b of books?.books ?? []) {
      if (b?.library == null) continue;
      const e = entries.find(x => x?.id === b.library);
      if (!e) errs.push(`books.json: ${b.id}의 library ${b.library}이 책장에 없음`);
      else if (e.title !== b.title) errs.push(`books.json: ${b.id}의 제목이 책장 책(${e.title})과 다름 — 다 읽은 책 표시가 제목으로 맞춤`);
    }
  } else for (const b of books?.books ?? []) if (b?.library != null) errs.push(`books.json: ${b.id}의 library ${b.library}이 책장에 없음`);
  if (existsSync(`${root}/lessons/index.json`)) {
    const idx = read(`${root}/lessons/index.json`);
    if (!cur) errs.push(`lessons/index.json: 교육과정 계획(${curPath})이 없어 검사할 수 없음`);
    else if (idx) {
      tag('lessons/index.json', validateLessonIndex(idx, cur));
      const units = new Set((cur.levels?.grade3?.수학?.units ?? []).map(u => u?.id));
      const files = list('lessons').filter(f => f !== 'index');
      const entries = (Array.isArray(idx.math3) ? idx.math3 : []).flatMap(u => (Array.isArray(u?.lessons) ? u.lessons : []).map(l => ({ ...l, unit: u.unit })));
      for (const f of files) if (!entries.some(e => e.id === f)) errs.push(`lessons/index.json: lessons/${f}.json이 목록에 없음`);
      for (const e of entries) {
        if (!files.includes(e.id)) { errs.push(`lessons/index.json: ${e.id}의 파일이 없음`); continue; }
        const lesson = read(`${root}/lessons/${e.id}.json`);
        if (!lesson) continue;
        tag(`lessons/${e.id}.json`, validateLesson(lesson, { units }));
        for (const k of ['id', 'unit', 'title']) if (lesson[k] !== e[k]) errs.push(`lessons/index.json: ${e.id}의 ${k}가 수업 파일과 다름`);
      }
    }
  }
  return errs;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const errs = validateAll();
  for (const e of errs) console.log(e);
  const pdir = 'site/content/problems';
  if (existsSync(pdir)) for (const f of readdirSync(pdir).filter(f => f.endsWith('.json'))) {
    try { for (const w of problemWarnings(JSON.parse(readFileSync(`${pdir}/${f}`, 'utf8')), f.slice(0, -5))) console.log(`경고: problems/${f} ${w}`); } catch {}   // 읽기 오류는 위 검사가 이미 알림
  }
  console.log(`${errs.length} errors`);
  process.exitCode = errs.length ? 1 : 0;
}
