import test from 'node:test'; import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { answerValue, evalCheck, validateProblems, validateBooks, validateLibraryBook, validateCurriculum, validateAll } from '../tools/validate-content.mjs';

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
