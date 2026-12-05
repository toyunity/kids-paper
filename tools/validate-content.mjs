// 신문 파일 검사기. 사람이 보기 전에 자동으로 나가므로, 하나라도 틀리면 내보내지 않는다(스펙 4.3).
// 직접 실행하면 site/content/ 아래 모든 파일과 index.json을 검사한다: node tools/validate-content.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SECTION_OF_DAY } from '../site/js/logic/content.js';
import { weekday } from '../site/js/logic/dates.js';

export const BANNED = ['살해', '살인', '사망자', '시신', '폭행', '총격', '전쟁', '테러', '자살', '성범죄', '마약', '학대', '납치'];
const SECTIONS = ['뉴스', '속담', '과학', '마음돌봄'];
const RULES = {
  grade3: { quiz: [4, 4], acts: [2, 2], chars: [900, 1200], kinds: { fact: 2, word: 1, think: 1 } },   // 실물 신문 수준 (2단계 4.10)
  grade1: { quiz: [2, 2], acts: [1, 1], sentences: [3, 5] },
  preschool: { quiz: [1, 2], acts: [1, 1], sentences: [2, 3] },
};

const str = v => typeof v === 'string' && v.trim().length > 0;
const sentences = body => body.split(/(?<=[.!?])\s+/).filter(s => s.trim()).length;
const inRange = (n, [lo, hi]) => n >= lo && n <= hi;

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
};

function walkText(v, at, out) {
  if (typeof v === 'string') out.push([at, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => walkText(x, `${at}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkText(x, at ? `${at}.${k}` : k, out);
}

export function validateIssue(issue) {
  const errs = [];
  if (!SECTIONS.includes(issue.section)) errs.push(`section: ${issue.section}은 없는 분야`);
  if (issue.date && SECTION_OF_DAY[weekday(issue.date)] !== issue.section) errs.push(`section: ${issue.date}은 ${SECTION_OF_DAY[weekday(issue.date)] ?? '쉬는 날'} 날`);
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
    if (rule.kinds) {
      const n = k => quiz.filter(q => q?.kind === k).length;
      if (Object.entries(rule.kinds).some(([k, c]) => n(k) !== c) || quiz.some(q => !(q?.kind in rule.kinds))) errs.push(`${at}.quiz: kind는 fact 2, word 1, think 1이어야 함`);
      if (!acts.some(a => a?.type === 'write' || a?.type === 'opinion')) errs.push(`${at}.activities: write나 opinion이 하나 이상 있어야 함`);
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

export function validateAll(root = 'site/content') {
  const errs = [];
  const read = p => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { errs.push(`${p}: JSON을 읽을 수 없음 (${e.message})`); return null; } };
  const index = read(`${root}/index.json`) ?? { issues: [], spares: [] };
  const list = dir => existsSync(`${root}/${dir}`) ? readdirSync(`${root}/${dir}`).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort() : [];
  for (const [key, dir] of [['issues', 'issues'], ['spares', 'spares']]) {
    const files = list(dir), listed = [...(index[key] ?? [])].sort();
    for (const f of files) if (!listed.includes(f)) errs.push(`index.json: ${dir}/${f}.json이 목록에 없음`);
    for (const f of listed) if (!files.includes(f)) errs.push(`index.json: ${f}의 파일이 없음`);
    for (const f of files) {
      const issue = read(`${root}/${dir}/${f}.json`);
      if (!issue) continue;
      if (dir === 'issues' && issue.date !== f) errs.push(`${dir}/${f}.json: date가 파일 이름과 다름`);
      for (const e of validateIssue(issue)) errs.push(`${dir}/${f}.json: ${e}`);
    }
  }
  return errs;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const errs = validateAll();
  for (const e of errs) console.log(e);
  console.log(`${errs.length} errors`);
  process.exitCode = errs.length ? 1 : 0;
}
