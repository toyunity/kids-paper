import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { addDays } from '../site/js/logic/dates.js';
import { answerValue, evalCheck, validateProblems, PICTURE_FROM, problemWarnings, validateBooks, validateLibraryBook, validateCurriculum, validateAll, validateLesson, validateLessonIndex } from '../tools/validate-content.mjs';

const S = id => ({ sources: ['https://a.example/1', 'https://b.example/2'], units: [{ id, title: '단원', standards: [], concepts: ['개념'] }] });
const cur = () => ({
  levels: { grade3: { 국어: S('k3-1'), 수학: S('m3-1'), 과학: S('s3-1'), 사회: S('o3-1') }, grade1: { 국어: S('k1-1'), 수학: S('m1-1') } },
  weeks: [{ monday: '2026-12-07', grade3: { 국어: 'k3-1', 수학: 'm3-1', 과학: 's3-1', 사회: 'o3-1' }, grade1: { 국어: 'k1-1', 수학: 'm1-1' } }],
});
const P = (subject, unit) => ({ subject, unit, type: 'choice', q: '문제', options: ['50', '60'], answer: 1, explain: '풀이', ...(subject === '수학' ? { check: '(12 + 8) × 3' } : {}) });
const day = (level, mix) => Object.entries(mix).flatMap(([sub, n]) => Array.from({ length: n }, () => P(sub, cur().weeks[0][level][sub])));
const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];
const good = () => ({ week: '2026-12-07', levels: {
  grade3: Object.fromEntries(DAYS.map(d => [d, day('grade3', { 국어: 3, 수학: 3, 과학: 2, 사회: 2 })])),
  grade1: Object.fromEntries(DAYS.map(d => [d, day('grade1', { 국어: 5, 수학: 5 })])),
} });
const change = f => { const g = good(); f(g); return g; };
// 그림 규칙이 켜진 주(PICTURE_FROM)의 같은 도우미: 문제 모두에 큰 사진
const IMG = { src: 'https://upload.wikimedia.org/a.jpg', page: 'https://commons.wikimedia.org/wiki/File:A.jpg', credit: '누구 / CC BY-SA 4.0' };
const curP = () => { const c = cur(); c.weeks[0].monday = PICTURE_FROM; return c; };
const goodP = () => { const g = good(); g.week = PICTURE_FROM;
  for (const lv of Object.keys(g.levels)) g.levels[lv] = Object.fromEntries(Object.values(g.levels[lv]).map((qs, i) => [addDays(PICTURE_FROM, i), qs.map(q => ({ ...q, image: IMG }))]));
  return g; };
const changeP = f => { const g = goodP(); f(g); return g; };

test('answerValue: 숫자·단위·분수·대분수·시간', () => {
  assert.equal(answerValue('24개'), 24); assert.equal(answerValue('36 cm'), 36); assert.equal(answerValue('2.5 cm'), 2.5);
  assert.equal(answerValue('3/4'), 0.75); assert.equal(answerValue('1과 3/4'), 1.75); assert.equal(answerValue('2와 1/2'), 2.5);
  assert.equal(answerValue('1시간 20분'), 80); assert.equal(answerValue('2시간'), 120); assert.equal(answerValue('45분'), 45);
  assert.equal(answerValue('1분 20초'), 80); assert.equal(answerValue('1,200원'), 1200);
  assert.equal(answerValue('사과'), null);
});
test('evalCheck: 사칙연산만, 다른 글자는 null', () => {
  assert.equal(evalCheck('(12 + 8) × 3'), 60); assert.equal(evalCheck('45 ÷ 5 - 2'), 7); assert.equal(evalCheck('3/4'), 0.75);
  assert.equal(evalCheck('alert(1)'), null); assert.equal(evalCheck('2**3'), null); assert.equal(evalCheck('3//4'), null);
  assert.equal(evalCheck('1/0'), null); assert.equal(evalCheck(''), null); assert.equal(evalCheck(undefined), null);
});
test('문제 파일: 개수·과목 구성·단원·정답·check', () => {
  assert.deepEqual(validateProblems(good(), cur(), '2026-12-07'), []);
  assert.deepEqual(validateProblems(change(g => delete g.levels.grade3['2026-12-11']), cur(), '2026-12-07'), []);   // 쉬는 날은 빼도 됨
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][3].answer = 0; }), cur(), '2026-12-07').join(), /check/);   // 수학: check 60, 보기 '50'
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][0].unit = 'k3-2'; }), cur(), '2026-12-07').join(), /unit/);
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-12'] = g.levels.grade3['2026-12-11']; }), cur(), '2026-12-07').join(), /평일/);
  assert.match(validateProblems(change(g => { g.levels.grade1['2026-12-08'].pop(); }), cur(), '2026-12-07').join(), /수학/);
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][0].subject = '미술'; }), cur(), '2026-12-07').join(), /subject/);
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][0].explain = ''; }), cur(), '2026-12-07').join(), /explain/);
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][0].answer = 5; }), cur(), '2026-12-07').join(), /answer/);
  assert.match(validateProblems(change(g => { g.levels.grade3['2026-12-08'][0].q = '전쟁 문제'; }), cur(), '2026-12-07').join(), /금지/);
  assert.match(validateProblems(change(g => { g.week = '2026-12-14'; }), cur(), '2026-12-14').join(), /weeks/);   // 계획에 없는 주
  assert.match(validateProblems(good(), cur(), '2026-12-14').join(), /week/);
});

const book = (id, extra = {}) => ({ id, title: '책', author: '지은이', levels: ['grade3'], kind: '동화', textbook: null, summary: '줄거리예요. 재미있어요.', questions: ['왜 그랬을까요?', '나라면 어떻게 할까요?'], source: 'https://lib.example/b', ...extra });
test('books.json: source·id 중복·금지 낱말', () => {
  assert.deepEqual(validateBooks({ books: [book('b-1'), book('b-2', { textbook: '3-1 국어 3단원', library: 'l-1' })] }), []);
  assert.match(validateBooks({ books: [book('b-1', { source: undefined })] }).join(), /source/);
  assert.match(validateBooks({ books: [book('b-1', { source: 'http://lib.example' })] }).join(), /source/);
  assert.match(validateBooks({ books: [book('b-1'), book('b-1')] }).join(), /id/);
  assert.match(validateBooks({ books: [book('b-1', { summary: '전쟁 이야기예요.' })] }).join(), /금지/);
  assert.match(validateBooks({ books: [book('b-1', { kind: '만화' })] }).join(), /kind/);
  assert.match(validateBooks({ books: [book('b-1', { questions: ['하나'] })] }).join(), /questions/);
  assert.match(validateBooks({ books: [book('b-1', { levels: ['grade9'] })] }).join(), /levels/);
  assert.match(validateBooks({}).join(), /books/);
});

const lib = (extra = {}) => ({ id: 'l-1', title: '세종대왕', author: '다시 씀', kind: '위인전', levels: ['grade3'], sources: ['https://a.example/1', 'https://b.example/2'],
  chapters: [{ title: '어린 시절', pages: [{ text: '가'.repeat(300) }, { text: '나', emoji: '📚' }] }], ...extra });
test('책장 책: 쪽 글자 수 상한, 위인전은 sources 2개', () => {
  assert.deepEqual(validateLibraryBook(lib()), []);
  assert.match(validateLibraryBook(lib({ chapters: [{ title: '장', pages: [{ text: '가'.repeat(301) }] }] })).join(), /300/);
  assert.match(validateLibraryBook(lib({ levels: ['grade1'], chapters: [{ title: '장', pages: [{ text: '가'.repeat(81) }] }] })).join(), /80/);
  assert.match(validateLibraryBook(lib({ levels: ['preschool'], chapters: [{ title: '장', pages: [{ text: '가'.repeat(41) }] }] })).join(), /40/);
  assert.match(validateLibraryBook(lib({ sources: ['https://a.example/1'] })).join(), /sources/);
  assert.deepEqual(validateLibraryBook(lib({ kind: '동화', sources: [] })), []);
  assert.match(validateLibraryBook(lib({ chapters: [] })).join(), /chapters/);
  assert.match(validateLibraryBook(lib({ chapters: [{ title: '장', pages: [{ text: '나', image: { src: 'https://evil.example/x.jpg', credit: 'a', page: 'https://commons.wikimedia.org/wiki/File:X.jpg' } }] }] })).join(), /image/);
  assert.match(validateLibraryBook(lib({ chapters: [{ title: '장', pages: [{ text: '전쟁이 났어요.' }] }] })).join(), /금지/);
});
test('curriculum: 단원 id 겹침 없음, weeks 단원이 목록에 있음, 출처 2개', () => {
  assert.deepEqual(validateCurriculum(cur()), []);
  assert.match(validateCurriculum((c => { c.levels.grade3.수학.units[0].id = 'k3-1'; return c; })(cur())).join(), /id/);
  assert.match(validateCurriculum((c => { c.weeks[0].grade3.과학 = 's3-9'; return c; })(cur())).join(), /weeks/);
  assert.match(validateCurriculum((c => { c.levels.grade1.국어.sources.pop(); return c; })(cur())).join(), /sources/);
  assert.match(validateCurriculum((c => { c.weeks[0].monday = '2026-12-08'; return c; })(cur())).join(), /월요일/);
  assert.match(validateCurriculum((c => { delete c.levels.grade3.사회; return c; })(cur())).join(), /사회/);
});
test('validateAll: 문제·도서·책장·교육과정 파일까지 검사', () => {
  const root = mkdtempSync(tmpdir() + '/content-');
  for (const d of ['issues', 'spares', 'problems', 'library']) mkdirSync(`${root}/${d}`);
  const w = (p, v) => writeFileSync(`${root}/${p}`, JSON.stringify(v));
  w('index.json', { issues: [], spares: [] });
  w('curriculum.json', cur());
  w('problems/2026-12-07.json', good());
  w('problems/2026-12-14.json', { ...good(), week: '2026-12-14' });
  w('books.json', { books: [book('b-1', { title: '세종대왕', library: 'l-1' }), book('b-2', { library: 'l-9' }), book('b-3', { title: '세종', library: 'l-1' })] });
  w('library/index.json', { books: [{ id: 'l-1', title: '세종대왕', author: '다시 씀', kind: '위인전', levels: ['grade3'], pages: 3 }] });
  w('library/l-1.json', lib());
  w('library/l-2.json', lib({ id: 'l-2' }));
  const errs = validateAll(root, `${root}/curriculum.json`);
  assert.ok(errs.some(e => e.startsWith('problems/2026-12-14.json') && e.includes('weeks')), errs.join('\n'));
  assert.ok(errs.some(e => e.includes('l-9')), errs.join('\n'));                      // 도서가 가리키는 책장 책이 없음
  assert.ok(errs.some(e => e.includes('library/l-2.json이 목록에 없음')), errs.join('\n'));
  assert.ok(errs.some(e => e.includes('l-1') && e.includes('pages')), errs.join('\n'));   // 목록은 3쪽, 실제는 2쪽
  assert.ok(errs.some(e => e.includes('b-3') && e.includes('제목')), errs.join('\n'));   // 다 읽은 책 ✔·보너스가 제목으로 맞추므로 같아야 함
  assert.equal(errs.length, 5, errs.join('\n'));
});
test('answerValue: 시각(시·분·초)과 겹친 길이 단위는 모든 자리를 셈', () => {
  assert.equal(answerValue('2시 30분'), 150); assert.notEqual(answerValue('3시 30분'), answerValue('4시 30분'));
  assert.equal(answerValue('3시 20분 10초'), 12010); assert.equal(answerValue('1시간 20분 10초'), 4810);
  assert.equal(answerValue('3 cm 6 mm'), 36); assert.equal(answerValue('3cm 6mm'), 36);
  assert.equal(answerValue('4 km 300 m'), 4300); assert.equal(answerValue('2 m 15 cm'), 215);
  assert.equal(answerValue('36 mm'), 36);
});
test('check가 있으면 정답과 같은 값의 다른 보기는 거절(어느 쪽이 맞는지 check로 가릴 수 없음)', () => {
  const twin = o => change(g => { Object.assign(g.levels.grade3['2026-12-08'][3], { options: o, answer: 0, check: '400 + 500' }); });
  assert.match(validateProblems(twin(['약 900명이라서 열 수 없어요.', '약 900명이라서 열 수 있어요.', '약 800명']), cur(), '2026-12-07').join(), /같은 값/);
  assert.deepEqual(validateProblems(twin(['약 900명이라서 열 수 없어요.', '약 1000명이 넘어서 열 수 있어요.', '약 800명']), cur(), '2026-12-07'), []);
});

test('수학 수업을 여는 주부터 3학년 교과 문제는 국어 3·과학 2·사회 2 (Review Focus 5)', () => {
  const c = { ...cur(), mathLessonsFrom: '2026-12-07' };
  const noMath = change(g => { for (const d of DAYS) g.levels.grade3[d] = day('grade3', { 국어: 3, 과학: 2, 사회: 2 }); });
  assert.deepEqual(validateProblems(noMath, c, '2026-12-07'), []);
  assert.match(validateProblems(good(), c, '2026-12-07').join(), /수학/);    // 수학이 남아 있으면 거절
  assert.deepEqual(validateProblems(good(), { ...cur(), mathLessonsFrom: '2026-12-14' }, '2026-12-07'), []);   // 그 전 주는 지금 규칙
  assert.match(validateProblems(noMath, cur(), '2026-12-07').join(), /수학 3문제/);   // 날짜가 없으면 지금 규칙
  assert.deepEqual(validateCurriculum(c), []);
  assert.match(validateCurriculum({ ...cur(), mathLessonsFrom: '2026-12-08' }).join(), /mathLessonsFrom/);   // 월요일이 아님
});

// ---- 수학 수업 파일 ----
const UNITS = new Set(['m3-1']);
const NUM = (a, op, b, answer, layout = 'vertical') => ({ type: 'num', check: `${a} ${op} ${b}`, answer, layout, explain: `${a} ${op} ${b} = ${answer}` });
const WORD = (a, b) => ({
  type: 'word', text: `하늘이는 구슬 ${a}개를, 바다는 ${b}개를 가졌어요. 모두 몇 개인지 구해요. 한 개의 무게나 구슬 색은 묻지 않아요.`,
  ask: '모두 몇 개', decoys: ['한 개의 무게', '구슬 색'], known: [a, b], op: '+', check: `${a} + ${b}`, answer: a + b,
  unit: '개', unitDecoys: ['명', '장'], frame: `{${a}} + {${b}} = {${a + b}}`, model: '합치기', explain: '두 수를 더해요.',
});
const lesson = () => ({
  id: 'm3-1-01', unit: 'm3-1', title: '세 자리 수 덧셈', goal: '받아올림이 있는 덧셈을 해요.', carries: [1, 2],
  learn: [
    { say: '수 모형으로 248을 나타내요.', fig: { fig: 'blocks', a: 248 } },
    { say: '248에 135를 더해요.', fig: { fig: 'vertical', a: 248, b: 135, op: '+', frames: ['show', 'ones'] }, check: '248 + 135' },
    { say: '일의 자리에서 10이 되면 십의 자리로 올려요.', fig: { fig: 'blocks', a: 248, b: 135, op: '+', frames: ['show', 'ones', 'carry-ones'] }, check: '248 + 135' },
  ],
  worked: [
    { ...NUM(248, '+', 135, 383), steps: [
      { say: '일의 자리: 8 + 5 = 13, 3을 쓰고 1을 올려요.', frame: 'ones', check: '8 + 5 - 10', value: 3 },
      { say: '십의 자리: 4 + 3 + 1 = 8.', frame: 'tens', check: '4 + 3 + 1', value: 8 },
      { say: '백의 자리: 2 + 1 = 3.', frame: 'hundreds', check: '2 + 1', value: 3 },
    ] },
    WORD(248, 135),
  ],
  practice: [NUM(362, '+', 129, 491), NUM(127, '+', 256, 383), NUM(345, '+', 218, 563, 'row'),
    { type: 'choice', q: '248 + 135의 일의 자리 숫자는?', options: ['2', '3', '8'], answer: 1, explain: '8 + 5 = 13이라서 3.' }, WORD(365, 127)],
  check: [[NUM(156, '+', 229, 385), NUM(238, '+', 154, 392), WORD(156, 229)], [NUM(274, '+', 118, 392), NUM(185, '+', 237, 422), WORD(238, 154)]],
});
const bad = f => { const l = lesson(); f(l); return validateLesson(l, { units: UNITS }).join('\n'); };

test('수업 파일: 맞는 수업은 오류 없음', () => assert.deepEqual(validateLesson(lesson(), { units: UNITS }), []));
test('수업 파일: 하나씩 망가뜨리면 그 오류가 나옴', () => {
  assert.match(bad(l => { l.worked[0].answer = 384; }), /answer/);
  assert.match(bad(l => { l.worked[0].steps[0].value = 4; }), /ones 자리 답은 3인데 4/);
  assert.match(bad(l => { l.worked[0].steps[0].check = '8 + 5'; }), /check/);
  assert.match(bad(l => { l.learn[1].fig.b = 136; }), /fig/);
  assert.match(bad(l => { l.learn[2].fig.frames.push('borrow-tens'); }), /frames/);
  assert.match(bad(l => { l.learn[0].say = '가'.repeat(101); }), /100자/);
  assert.match(bad(l => { l.check[0][2] = { type: 'choice', q: '?', options: ['1', '2'], answer: 0, explain: '.' }; }), /num·word/);
  assert.match(bad(l => { l.check[1].pop(); }), /3문제/);
  assert.match(bad(l => { l.worked[1].ask = '없는 말'; }), /ask/);
  assert.match(bad(l => { l.worked[1].text = l.worked[1].text.replace('135개', '여러 개'); }), /known: 두 수가 text에 따로 떨어진 수로 있어야/);
  // 3자리 수 238 안의 38은 따로 누를 수 없다
  assert.match(bad(l => { l.worked[1].text = l.worked[1].text.replace('135개', '1235개'); }), /known: 두 수가 text에 따로 떨어진 수로 있어야/);
  assert.doesNotMatch(bad(l => { l.worked[1].text += ' 구슬 2개도 있어요.'; }), /known/);
  assert.match(bad(l => { l.worked[1].op = '-'; }), /op/);
  assert.match(bad(l => { l.worked[1].frame = '{248} + {999} = {383}'; }), /frame/);
  assert.match(bad(l => { l.worked[1].frame = '{248} + {135} = □'; }), /frame/);
  assert.match(bad(l => { l.practice[0] = { ...NUM(487, '+', 312, 700, 'row'), q: '487 + 312를 어림하면?', check: '400 + 300', round: 100 }; }), /round/);
  assert.match(bad(l => { l.worked[1] = NUM(100, '+', 200, 300); l.practice[4] = NUM(100, '+', 200, 300); l.check.forEach((s, i) => { s[2] = NUM(100, '+', 200, 300); }); }), /서술형/);
  assert.match(bad(l => { l.unit = 'm3-9'; }), /unit/);
  assert.match(bad(l => { l.carries = [2, 2]; }), /carries/);
  assert.match(bad(l => { l.borrows = [1, 1]; l.practice[0] = NUM(523, '-', 100, 423); }), /borrows/);
  assert.match(bad(l => { l.worked[1].text += ' 전쟁'; }), /금지/);
});
test('수업 파일: 그림의 받아올림·받아내림 단계는 실제 셈과 맞아야 함', () => {
  const card = (a, op, b, frames) => l => { l.learn[2] = { say: '그림', fig: { fig: 'blocks', a, b, op, frames }, check: `${a} ${op} ${b}` }; };
  const ok = f => { const l = lesson(); f(l); return validateLesson(l, { units: UNITS }); };
  assert.match(bad(card(213, '+', 145, ['show', 'carry-ones'])), /frames/);          // 일의 자리 3 + 5: 받아올림 없음
  assert.match(bad(card(248, '+', 135, ['show', 'carry-tens'])), /frames/);          // 십의 자리 4 + 3 + 1: 받아올림 없음
  assert.match(bad(card(358, '-', 124, ['show', 'borrow-tens'])), /frames/);         // 일의 자리 8 − 4: 받아내림 없음
  assert.match(bad(card(352, '-', 127, ['show', 'borrow-hundreds'])), /frames/);     // 십의 자리 4 − 2: 받아내림 없음
  assert.match(bad(card(248, '+', 135, ['show', 'ones', 'carry-ones', 'carry-ones'])), /frames/);   // 같은 이름 두 번
  assert.match(bad(card(302, '-', 158, ['show', 'borrow-tens', 'borrow-hundreds'])), /frames/);     // 0인 십: 백을 두 번 풂
  assert.match(bad(l => { l.learn[2] = { say: '그림', fig: { fig: 'blocks', a: 248, op: '+', frames: ['carry-ones'] } }; }), /frames/);   // b 없음
  assert.deepEqual(ok(card(302, '-', 158, ['show', 'borrow-hundreds', 'borrow-tens', 'ones', 'tens', 'hundreds', 'result'])), []);
  assert.deepEqual(ok(card(130, '-', 49, ['show', 'borrow-tens', 'ones', 'borrow-hundreds', 'tens', 'hundreds', 'result'])), []);
  assert.deepEqual(ok(card(785, '+', 467, ['show', 'ones', 'carry-ones', 'tens', 'carry-tens', 'hundreds', 'result'])), []);
});
test('수업 파일: 마지막 단계는 윗자리 전체, 어림은 반올림한 수와 맞으면 통과', () => {
  const ok = l => validateLesson(l, { units: UNITS });
  const big = { ...NUM(785, '+', 467, 1252), steps: [
    { say: '일', frame: 'ones', check: '5 + 7 - 10', value: 2 }, { say: '십', frame: 'tens', check: '8 + 6 + 1 - 10', value: 5 },
    { say: '백', frame: 'hundreds', check: '7 + 4 + 1', value: 12 }] };
  const l = lesson(); l.carries = [1, 3]; l.worked[0] = big; l.practice[0] = NUM(785, '+', 467, 1252); l.practice[1] = NUM(365, '+', 478, 843);
  assert.deepEqual(ok(l), []);
  big.steps[2].value = 2; big.steps[2].check = '2';
  assert.match(ok(l).join(), /value/);
  const r = lesson(); r.practice[0] = { ...NUM(487, '+', 312, 800, 'row'), q: '487 + 312를 어림하면?', check: '500 + 300', round: 100 };
  assert.deepEqual(ok(r), []);
});

const LIDX = () => ({ math3: [{ unit: 'm3-1', title: '덧셈과 뺄셈', from: '2026-12-07', lessons: [{ id: 'm3-1-01', title: '세 자리 수 덧셈' }] }] });
test('수업 목록: from·id 검사', () => {
  assert.deepEqual(validateLessonIndex(LIDX(), cur()), []);
  const m = f => { const x = LIDX(); f(x); return validateLessonIndex(x, cur()).join('\n'); };
  assert.match(m(x => { x.math3[0].from = '2026-12-14'; }), /from/);
  assert.match(m(x => { x.math3[0].lessons.push({ id: 'm3-1-01', title: '또' }); }), /id/);
  assert.match(m(x => { x.math3[0].lessons[0].id = 'm3-2-01'; }), /id/);
  assert.match(m(x => { x.math3[0].unit = 'm3-9'; }), /unit/);
  assert.match(m(x => { x.math3[0].lessons[0].title = ''; }), /title/);
});
test('validateAll: 수업 목록과 파일이 맞는지', () => {
  const root = mkdtempSync(tmpdir() + '/content-'); mkdirSync(`${root}/lessons`);
  const w = (p, v) => writeFileSync(`${root}/${p}`, JSON.stringify(v));
  w('index.json', { issues: [], spares: [] }); w('curriculum.json', cur()); w('lessons/index.json', LIDX()); w('lessons/m3-1-01.json', lesson());
  assert.deepEqual(validateAll(root, `${root}/curriculum.json`), []);
  w('lessons/m3-1-02.json', lesson());
  w('lessons/m3-1-01.json', { ...lesson(), title: '다른 제목' });
  const errs = validateAll(root, `${root}/curriculum.json`);
  assert.ok(errs.some(e => e.includes('m3-1-02') && e.includes('목록에 없음')), errs.join('\n'));
  assert.ok(errs.some(e => e.includes('m3-1-01') && e.includes('title')), errs.join('\n'));
  const x = LIDX(); x.math3[0].lessons.push({ id: 'm3-1-03', title: '없는 파일' }); w('lessons/index.json', x);
  assert.ok(validateAll(root, `${root}/curriculum.json`).some(e => e.includes('m3-1-03의 파일이 없음')));
});

test('수업 파일: 잘못된 칸이 있어도 던지지 않고 오류로 알림', () => {
  const l = lesson();
  delete l.worked[1].text; l.worked[1].frame = 5; l.worked[1].unitDecoys = 'x';
  l.worked[0].steps = 'x'; l.learn[0] = null; l.learn[1].fig = 'x'; l.practice[0] = null; l.check[0] = 'x'; l.check[1][0] = null;
  const errs = validateLesson(l, { units: UNITS });
  assert.ok(errs.some(e => e.includes('worked[1].ask')), errs.join('\n'));
  assert.ok(errs.some(e => e.includes('worked[0].steps')), errs.join('\n'));
  assert.doesNotThrow(() => validateLesson({}, { units: UNITS }));
  assert.doesNotThrow(() => validateLesson(null, { units: UNITS }));
  const cu = cur(); cu.levels.grade3.수학.units.push(null);
  assert.doesNotThrow(() => validateLessonIndex({ math3: [null, { unit: 'm3-1', lessons: 'x' }] }, cu));
});

test('그림 문제 칸', () => {
  const D = addDays(PICTURE_FROM, 1);
  assert.deepEqual(validateProblems(goodP(), curP(), PICTURE_FROM), []);
  const one = f => validateProblems(changeP(g => f(g.levels.grade3[D][0])), curP(), PICTURE_FROM).join();
  assert.match(one(q => { q.optionImages = [IMG]; }), /optionImages/);                         // 보기 2개인데 사진 1장
  assert.match(one(q => { q.optionImages = [IMG, { ...IMG, src: 'http://x/a.jpg' }]; }), /upload\.wikimedia\.org/);
  assert.match(one(q => { q.fill = '펭귄이 걸어요.'; }), /fill/);                                // 빈칸 없음
  assert.match(one(q => { q.fill = '___이 ___ 걸어요.'; }), /fill/);                             // 빈칸 둘
  assert.equal(one(q => { q.fill = '펭귄이 ___ 걸어요.'; }), '');
  assert.match(one(q => { q.things = { emoji: '🍎', n: 7 }; }), /things/);                     // 3학년 국어에는 못 씀
});
test('과목 첫 문제에는 그림', () => {
  const D = addDays(PICTURE_FROM, 1);
  const errs = validateProblems(changeP(g => { delete g.levels.grade3[D][0].image; }), curP(), PICTURE_FROM);
  assert.match(errs.join(), /국어 첫 문제에 그림이 없음/);
  assert.deepEqual(validateProblems(changeP(g => { delete g.levels.grade3[D][1].image; }), curP(), PICTURE_FROM), []);   // 둘째 문제는 오류 아님
  assert.deepEqual(validateProblems(change(g => { delete g.levels.grade3['2026-12-08'][0].image; }), cur(), '2026-12-07'), []);   // 예전 주는 그대로
});
test('그림 80% 아래는 경고만', () => {
  const D = addDays(PICTURE_FROM, 1);
  const g = changeP(x => x.levels.grade3[D].forEach((q, i, all) => { if (all.findIndex(o => o.subject === q.subject) !== i) delete q.image; }));
  assert.deepEqual(validateProblems(g, curP(), PICTURE_FROM), []);
  assert.match(problemWarnings(g, PICTURE_FROM).join(), /grade3\.\d{4}-\d{2}-\d{2}: 그림 문제 \d+\/10/);
  assert.deepEqual(problemWarnings(goodP(), PICTURE_FROM), []);
});
test('그림 칸: 자리표시 출처와 같이 못 쓰는 칸', () => {
  const D = addDays(PICTURE_FROM, 1);
  const one = (lv, i, f) => validateProblems(changeP(g => f(g.levels[lv][D][i])), curP(), PICTURE_FROM).join();
  assert.match(one('grade3', 0, q => { q.image = { ...IMG, credit: '<지은이> / <라이선스>' }; }), /자리표시/);
  assert.match(one('grade3', 0, q => { q.fill = '펭귄이 ___ 걸어요.'; q.optionImages = [IMG, IMG]; }), /같이/);
  assert.match(one('grade3', 0, q => { q.optionImages = [IMG, IMG]; }), /같이/);                    // image와 optionImages
  assert.match(one('grade1', 5, q => { q.things = { emoji: '🍎', n: 3 }; q.fill = '사과 ___개'; }), /같이/);   // 1학년 수학
  assert.equal(one('grade1', 5, q => { delete q.image; q.things = { emoji: '🍎', n: 3 }; }), '');
});
