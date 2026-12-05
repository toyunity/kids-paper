import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateIssue } from '../tools/validate-content.mjs';
import { issueFor, levelView } from '../site/js/logic/content.js';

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
test('날짜별 고르기 (Review Focus 3)', () => {
  const idx = { issues: ['2027-01-11'], spares: ['spare-01', 'spare-02'] };
  assert.deepEqual(issueFor('2027-01-11', idx), { path: 'content/issues/2027-01-11.json' });
  assert.equal(issueFor('2027-01-16', idx), null);                       // 토요일
  const a = issueFor('2027-01-12', idx); assert.match(a.path, /^content\/spares\/spare-0[12]\.json$/);
  assert.deepEqual(issueFor('2027-01-12', idx), a);                        // 같은 날은 같은 비축 주제
  assert.equal(issueFor('2027-01-12', { issues: [], spares: [] }), null);
});
test('날짜와 분야가 맞아야 함', () => {
  assert.deepEqual(mut(c => c.date = '2027-01-12'), []);                          // 화요일 = 속담
  assert.ok(mut(c => c.date = '2027-01-13').some(e => e.includes('section')));  // 수요일은 과학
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
