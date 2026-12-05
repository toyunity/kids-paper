import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateIssue } from '../tools/validate-content.mjs';
import { issueFor, levelView, hanjaOf, heroOf } from '../site/js/logic/content.js';

const ok = JSON.parse(readFileSync('test/fixtures/issue-ok.json', 'utf8'));
const mut = f => { const c = structuredClone(ok); f(c); return validateIssue(c); };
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
  const issue = { ...structuredClone(ok), date: '2026-12-15', section: '책', book: 'b-dog' };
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
  assert.deepEqual(mut(c => c.date = '2027-01-12'), []);                          // 화요일 = 속담
  assert.ok(mut(c => c.date = '2027-01-13').some(e => e.includes('section')));  // 수요일은 과학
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
  writeFileSync(root + '/issues/2027-01-12.json', JSON.stringify({ ...ok, date: '2027-01-12' }));
  writeFileSync(root + '/issues/2027-01-26.json', JSON.stringify({ ...ok, date: '2027-01-12' }));
  const errs = validateAll(root);
  assert.ok(errs.some(e => e.includes('2027-01-19의 파일이 없음')));
  assert.ok(errs.some(e => e.includes('2027-01-26.json이 목록에 없음')));
  assert.ok(errs.some(e => e.includes('date가 파일 이름과 다름')));
  assert.equal(errs.length, 3);
});
