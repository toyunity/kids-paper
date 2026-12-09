import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateIssue, validateWeeks } from '../tools/validate-content.mjs';
import { issueFor, levelView, hanjaOf, heroOf } from '../site/js/logic/content.js';

const ok = JSON.parse(readFileSync('test/fixtures/issue-ok.json', 'utf8'));
const mut = f => { const c = structuredClone(ok); f(c); return validateIssue(c); };
const fun = JSON.parse(readFileSync('test/fixtures/issue-fun.json', 'utf8'));   // 2026-12-15: 새 활동 규칙
const mutF = f => { const c = structuredClone(fun); f(c); return validateIssue(c); };
test('검사기', () => {
  assert.deepEqual(validateIssue(ok), []);
  assert.ok(mut(c => delete c.levels.preschool).some(e => e.includes('levels.preschool')));
  assert.ok(mut(c => c.levels.grade3.quiz[1].answer = 9).some(e => e.includes('answer')));
  assert.ok(mut(c => c.levels.grade3.quiz[0].evidence = '본문에 없는 문장').some(e => e.includes('evidence')));
  assert.ok(mut(c => c.levels.grade1.body += ' 전쟁이 났어요.').some(e => e.includes('금지')));
  assert.ok(mut(c => { c.section = '뉴스'; c.sources = []; }).some(e => e.includes('sources')));
  assert.deepEqual(mut(c => { c.section = '뉴스'; c.sources = ['https://news.example/a']; }), []);
  assert.ok(mut(c => c.levels.grade3.body = '짧아요.').some(e => e.includes('grade3.body')));
  assert.ok(mut(c => c.video = 'https://evil.example/v').some(e => e.includes('video')));
});
test('3학년: 실물 신문 수준 (900~1200자, 퀴즈 4개 fact·word·think, 쓰기 활동)', () => {
  const g3 = ok.levels.grade3;
  assert.ok(mut(c => c.levels.grade3.body = g3.body.slice(0, 850)).some(e => e.includes('grade3.body')));
  assert.ok(mut(c => c.levels.grade3.body = g3.body + g3.body).some(e => e.includes('grade3.body')));
  assert.ok(mut(c => c.levels.grade3.quiz.pop()).some(e => e.includes('grade3.quiz')));
  assert.ok(mut(c => c.levels.grade3.quiz[2].kind = 'fact').some(e => e.includes('kind')));
  assert.ok(mut(c => delete c.levels.grade3.quiz[3].kind).some(e => e.includes('kind')));
  assert.ok(mut(c => c.levels.grade3.activities = [{ type: 'draw', prompt: '그려요', panels: 1 }, { type: 'balance', pairs: [['가', '나']] }]).some(e => e.includes('write')));
  assert.deepEqual(mut(c => c.levels.grade3.activities[1] = { type: 'imagine', prompt: '상상해요', items: ['가'] }), []);   // opinion 하나면 됨
});
test('오늘의 단어 한자: 글자마다 한자·뜻·음, 음을 이으면 단어', () => {
  const taesan = [{ char: '泰', hun: '클', eum: '태' }, { char: '山', hun: '메', eum: '산' }];
  const withWord = (hanja, term = '태산') => mut(c => { c.word.term = term; c.word.hanja = hanja; });
  assert.deepEqual(withWord(taesan), []);
  assert.deepEqual(mut(c => delete c.word.hanja), []);   // 순우리말이면 없어도 됨
  assert.ok(withWord([taesan[0], { ...taesan[1], eum: '살' }]).some(e => e.includes('word.hanja')));   // 음이 단어와 다름
  assert.ok(withWord([taesan[0]]).some(e => e.includes('word.hanja')));                                 // 글자 수가 모자람
  assert.ok(withWord([taesan[0], { ...taesan[1], char: 'M' }]).some(e => e.includes('word.hanja')));    // 한자가 아님
  assert.ok(withWord([taesan[0], { ...taesan[1], char: '山山' }]).some(e => e.includes('word.hanja')));  // 한 칸에 한 자
  assert.ok(withWord([taesan[0], { ...taesan[1], hun: '' }]).some(e => e.includes('word.hanja')));      // 뜻 없음
  assert.ok(withWord([]).some(e => e.includes('word.hanja')));
  // 두음법칙: 단어에서는 '누', 본래 음은 '루'
  assert.deepEqual(mut(c => { c.levels.grade3.body += ' 누적'; c.word.term = '누적'; c.word.hanja = [{ char: '累', hun: '여러', eum: '누', eumBase: '루' }, { char: '積', hun: '쌓을', eum: '적' }]; }).filter(e => !e.includes('grade3.body')), []);
});
test('한자 풀이 글', () => {
  assert.deepEqual(hanjaOf({ hanja: [{ char: '累', hun: '여러', eum: '누', eumBase: '루' }, { char: '積', hun: '쌓을', eum: '적' }] }), { text: '累積', gloss: '累 여러 루(누) · 積 쌓을 적' });
  assert.equal(hanjaOf({ term: '티끌' }), null);
  assert.equal(hanjaOf({ hanja: [] }), null);
});
test('날짜별 고르기 (Review Focus 3)', () => {
  const idx = { issues: ['2027-01-11'], spares: ['spare-01', 'spare-02'] };
  assert.deepEqual(issueFor('2027-01-11', idx), { path: 'content/issues/2027-01-11.json' });
  assert.equal(issueFor('2027-01-16', idx), null);                       // 토요일
  const a = issueFor('2027-01-12', idx); assert.match(a.path, /^content\/spares\/spare-0[12]\.json$/);
  assert.deepEqual(issueFor('2027-01-12', idx), a);                        // 같은 날은 같은 비축 주제
  assert.equal(issueFor('2027-01-12', { issues: [], spares: [] }), null);
});
test('화요일은 속담·책·위인, 화요일 뉴스는 거절', () => {
  assert.deepEqual(mut(c => { c.date = '2026-12-08'; c.section = '위인'; }), []);
  assert.ok(mut(c => { c.date = '2026-12-08'; c.section = '뉴스'; }).some(e => e.includes('section')));
  assert.ok(mut(c => { c.date = '2026-12-09'; c.section = '위인'; }).some(e => e.includes('section')));   // 수요일은 과학
});
test('책 신문은 books.json에 있는 book이 필요', () => {
  const issue = { ...structuredClone(fun), date: '2026-12-15', section: '책', book: 'b-dog' };
  assert.deepEqual(validateIssue(issue, { bookIds: new Set(['b-dog']) }), []);
  assert.ok(validateIssue(issue, { bookIds: new Set() }).some(e => e.includes('book')));
  assert.ok(validateIssue(issue).some(e => e.includes('book')));
  assert.ok(validateIssue({ ...issue, book: undefined }, { bookIds: new Set(['b-dog']) }).some(e => e.includes('book')));
});
test('image는 위키미디어 주소와 credit·page가 필요', () => {
  const img = { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/640px-X.jpg', credit: '작가 / CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
  assert.deepEqual(mut(c => c.image = img), []);
  assert.ok(mut(c => c.image = { ...img, src: 'https://evil.example/x.jpg' }).some(e => e.includes('image')));
  assert.ok(mut(c => c.image = { ...img, src: 'https://upload.wikimedia.org.evil.example/x.jpg' }).some(e => e.includes('image')));
  assert.ok(mut(c => c.image = { ...img, page: 'https://evil.example/File:X.jpg' }).some(e => e.includes('image')));
  assert.ok(mut(c => c.image = { ...img, credit: '' }).some(e => e.includes('image')));
});
test('날짜와 분야가 맞아야 함', () => {
  assert.deepEqual(mutF(c => c.date = '2027-01-12'), []);                          // 화요일 = 속담
  assert.ok(mutF(c => c.date = '2027-01-13').some(e => e.includes('section')));  // 수요일은 과학
});
test('levelView: 책 id와 사진, 옛 신문은 null', () => {
  const img = { src: 'https://upload.wikimedia.org/x.jpg', credit: '작가 / CC0', page: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
  const v = levelView({ ...ok, book: 'b-x', image: img }, 'grade3');
  assert.equal(v.book, 'b-x'); assert.equal(v.image, img);
  const old = levelView(ok, 'grade3');
  assert.equal(old.book, null); assert.equal(old.image, null);
});
test('heroOf: 영상 → 사진 → 이모지', () => {
  const img = { src: 'https://upload.wikimedia.org/x.jpg', credit: '작가 / CC0', page: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
  assert.deepEqual(heroOf({ video: 'https://youtu.be/abcdefghijk', image: img, emoji: '📰' }), { kind: 'video', id: 'abcdefghijk' });
  assert.deepEqual(heroOf({ video: 'https://evil.example/v', image: img, emoji: '📰' }), { kind: 'image', ...img });
  assert.deepEqual(heroOf({ image: null, emoji: '📰' }), { kind: 'emoji', emoji: '📰' });
});
test('levelView', () => {
  const v = levelView(ok, 'grade1');
  assert.equal(v.title, '티끌 모아 태산'); assert.equal(v.quiz.length, 2); assert.equal(v.body, ok.levels.grade1.body);
});

import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { validateAll } from '../tools/validate-content.mjs';
test('목록과 파일이 맞아야 함', () => {
  const root = mkdtempSync(tmpdir() + '/content-');
  mkdirSync(root + '/issues'); mkdirSync(root + '/spares');
  writeFileSync(root + '/index.json', JSON.stringify({ issues: ['2027-01-12', '2027-01-19'], spares: [] }));
  writeFileSync(root + '/issues/2027-01-12.json', JSON.stringify({ ...fun, date: '2027-01-12' }));
  writeFileSync(root + '/issues/2027-01-26.json', JSON.stringify({ ...fun, date: '2027-01-12' }));
  const errs = validateAll(root);
  assert.ok(errs.some(e => e.includes('2027-01-19의 파일이 없음')));
  assert.ok(errs.some(e => e.includes('2027-01-26.json이 목록에 없음')));
  assert.ok(errs.some(e => e.includes('date가 파일 이름과 다름')));
  assert.equal(errs.length, 3);
});

test('재미 활동 규칙 (2026-12-14부터)', () => {
  assert.deepEqual(validateIssue(fun), []);
  assert.ok(mutF(c => c.levels.grade3.activities[1].example = undefined).some(e => e.includes('example')));
  assert.ok(mutF(c => c.levels.grade3.activities[1].prompt = '세 문장으로 써 보세요.').some(e => e.includes('세 문장')));
  assert.ok(mutF(c => c.levels.grade3.activities[0] = { type: 'opinion', prompt: '골라요', sides: ['가', '나'], example: '가' }).some(e => e.includes('쓰기')));   // 하루 쓰기 2개
  assert.deepEqual(mutF(c => c.levels.grade3.activities = [{ type: 'balance', pairs: [['가', '나']] }, { type: 'draw', prompt: '그려요', panels: 3 }]), []);   // 쓰기 없는 날 OK
  assert.ok(mutF(c => c.levels.grade3.activities[0].words[0].clue = c.levels.grade3.activities[0].words[0].answer + '예요').some(e => e.includes('clue')));
  assert.ok(mutF(c => c.levels.grade3.activities[0].words = [{ answer: '사과', clue: '가' }, { answer: '포도', clue: '나' }, { answer: '배추', clue: '다' }]).some(e => e.includes('이어')));
  assert.ok(mutF(c => c.levels.grade3.activities[0].words = [{ answer: '목표', clue: '가' }, { answer: '표범', clue: '나' }, { answer: '범인', clue: '다' }]).some(e => e.includes('본문')));   // 본문 낱말 1개뿐
  assert.ok(mutF(c => c.levels.grade3.activities[0].words.pop()).some(e => e.includes('crossword')));   // 3학년은 3~5개
  assert.ok(mutF(c => c.levels.grade1.activities = [{ type: 'hanja', char: '泰', words: ['태산', '태양', '태도', '태극'], answer: [0, 1], notes: ['가', '나', '다', '라'] }]).some(e => e.includes('hanja')));   // 1학년은 hanja 안 됨
  assert.deepEqual(mutF(c => c.levels.grade1.activities = [{ type: 'crossword', words: [{ answer: '목표', clue: '정해 둔 것' }, { answer: '표시', clue: '적어 둔 것' }] }]), []);   // 1학년 퍼즐 2개
});
test('비축분(날짜 없음)은 새 규칙', () => {
  const spare = structuredClone(ok);
  assert.ok(validateIssue(spare, { spare: true }).some(e => e.includes('example') || e.includes('세 문장')));
  assert.deepEqual(validateIssue(spare), []);   // 날짜 없는 일반 검사는 예전 규칙
});
test('hanja 활동: word.hanja의 글자, 음이 든 낱말 4~6개, 답 2~3개, notes', () => {
  const h = { type: 'hanja', char: '泰', words: ['태산', '태양', '태도', '태극'], answer: [0, 3], notes: ['클 태', '클 태가 아님', '모양 태', '클 태'] };
  const withH = c => { c.word.hanja = [{ char: '泰', hun: '클', eum: '태' }, { char: '山', hun: '메', eum: '산' }]; c.word.term = '태산'; };
  assert.deepEqual(mutF(c => { withH(c); c.levels.grade3.activities[0] = h; }), []);
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, char: '大' }; }).some(e => e.includes('char')));
  assert.ok(mutF(c => { delete c.word.hanja; c.levels.grade3.activities[0] = h; }).some(e => e.includes('char')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, words: ['태산', '사과', '태도', '태극'] }; }).some(e => e.includes('음')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, words: h.words.slice(0, 3), notes: h.notes.slice(0, 3), answer: [0, 1] }; }).some(e => e.includes('words')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, answer: [0, 1, 2, 3] }; }).some(e => e.includes('answer')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, answer: [0] }; }).some(e => e.includes('answer')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, answer: [0, 0] }; }).some(e => e.includes('answer')));
  assert.ok(mutF(c => { withH(c); c.levels.grade3.activities[0] = { ...h, notes: ['가'] }; }).some(e => e.includes('notes')));
  // 두음법칙: 본래 음(eumBase)이 든 낱말도 됨
  assert.deepEqual(mutF(c => { c.levels.grade3.body += ' 누적'; c.word.term = '누적'; c.word.hanja = [{ char: '累', hun: '여러', eum: '누', eumBase: '루' }, { char: '積', hun: '쌓을', eum: '적' }];
    c.levels.grade3.activities[0] = { type: 'hanja', char: '累', words: ['누적', '연루', '누나', '누리'], answer: [0, 1], notes: ['가', '나', '다', '라'] }; }).filter(e => !e.includes('grade3.body')), []);
});
test('기준일 전 신문은 예전 규칙', () => assert.deepEqual(validateIssue({ ...ok, date: '2026-12-08' }), []));
test('한 주 규칙', () => {
  const day = (d, g3, g1 = [{ type: 'balance', pairs: [['가', '나']] }]) => ({ date: d, levels: { grade3: { activities: g3 }, grade1: { activities: g1 } } });
  const W = { type: 'write', prompt: '한 문장으로 써요', example: '예' }, C = { type: 'crossword', words: [] }, H = { type: 'hanja' }, B = { type: 'balance', pairs: [['가', '나']] };
  const full = [day('2026-12-14', [C, W]), day('2026-12-15', [H, B]), day('2026-12-16', [W, B]), day('2026-12-17', [B, B]), day('2026-12-18', [B, B])];
  assert.deepEqual(validateWeeks(full), []);
  assert.deepEqual(validateWeeks(full.slice(0, 4)), []);   // 만드는 중인 주: 최소 규칙 안 봄
  assert.ok(validateWeeks([...full.slice(0, 3), day('2026-12-17', [W, B]), day('2026-12-18', [W, B])]).some(e => e.includes('쓰기')));   // 쓰기 4개
  assert.ok(validateWeeks([day('2026-12-14', [C, B]), ...full.slice(1, 2), day('2026-12-16', [B, B]), ...full.slice(3)]).some(e => e.includes('쓰기')));   // 다 있는 주에 쓰기 0개
  const noH = full.map(x => ({ ...x, levels: { ...x.levels, grade3: { activities: x.levels.grade3.activities.map(a => (a === H ? B : a)) } } }));
  assert.ok(validateWeeks(noH.map((x, i) => (i === 2 ? { ...x, word: { hanja: [{ char: '泰' }] } } : x))).some(e => e.includes('hanja')));   // 한자어 날이 있는데 한자 찾기가 없음
  assert.deepEqual(validateWeeks(noH), []);   // 한자어 날이 하나도 없으면 한자 찾기를 요구하지 않음 (한 주가 통째로 비축분이 되지 않게)
  assert.ok(validateWeeks(full.map(x => ({ ...x, levels: { ...x.levels, grade3: { activities: x.levels.grade3.activities.map(a => (a === C ? B : a)) } } }))).some(e => e.includes('crossword')));
  assert.ok(validateWeeks(full.map(x => ({ ...x, levels: { ...x.levels, grade1: { activities: [W] } } }))).some(e => e.includes('1학년')));   // 1학년 쓰기 5개
  assert.deepEqual(validateWeeks([day('2026-12-07', [W, W]), day('2026-12-08', [W, W]), day('2026-12-09', [W, W]), day('2026-12-10', [W, W]), day('2026-12-11', [W, W])]), []);   // 기준일 전 주는 안 봄
});

test('imagine은 항목 1개만 (항목마다 쓰기 칸이 생김)', () => {
  const im = items => mutF(c => c.levels.grade3.activities[1] = { type: 'imagine', prompt: '상상해서 한 문장으로 써 보세요.', items, example: '하늘을 나는 자전거요.' });
  assert.deepEqual(im(['나만의 발명품']), []);
  assert.ok(im(['깃털', '지방']).some(e => e.includes('items')));
});
