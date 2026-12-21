import test from 'node:test'; import assert from 'node:assert/strict';
import { picItemHtml, picIsRight, picRowText } from '../site/js/ui/picitem.js';
const IMG = n => ({ src: `https://upload.wikimedia.org/${n}.jpg`, page: 'https://commons.wikimedia.org/wiki/File:x', credit: '누구 / CC BY 4.0' });
const photoQ = { subject: '과학', type: 'choice', q: '물처럼 흐르는 것은?', options: ['얼음', '수돗물', '조약돌', '떡'], answer: 1, explain: '물은 흘러요.', optionImages: [IMG('a'), IMG('b'), IMG('c'), IMG('d')] };
test('보기 사진: 이름표와 alt가 남는다', () => {
  const h = picItemHtml(photoQ, { mode: 'solve' });
  for (const o of photoQ.options) { assert.match(h, new RegExp(`alt="${o}"`)); assert.match(h, new RegExp(`<b>${o}</b>`)); }
  assert.equal(h.split('data-v=').length - 1, 4);
  assert.doesNotMatch(h, /물은 흘러요/);
});
test('고치기: 처음엔 고른 것만 흐리게, 두 번째엔 풀이와 정답만', () => {
  const hint = picItemHtml(photoQ, { mode: 'hint', given: 0 });
  assert.match(hint, /data-v="0"[^>]*disabled/); assert.doesNotMatch(hint, /물은 흘러요/);
  const rev = picItemHtml(photoQ, { mode: 'reveal', given: 2 });
  assert.match(rev, /풀이: 물은 흘러요/); assert.match(rev, /class="[^"]*right[^"]*"[^>]*data-v="1"|data-v="1"[^>]*class="[^"]*right/);
  assert.equal((rev.match(/disabled/g) ?? []).length, 3);
});
test('빈칸 문장과 신문 근거 문장', () => {
  const fill = { subject: '국어', type: 'choice', q: '어울리는 말은?', fill: '펭귄이 ___ 걸어요.', options: ['뒤뚱뒤뚱', '훨훨'], answer: 0, explain: '…', image: IMG('p') };
  assert.match(picItemHtml(fill, { mode: 'solve', given: 1 }), /펭귄이 <span class="blank[^"]*">훨훨<\/span> 걸어요/);
  const news = { type: 'ox', q: '고래는 물고기예요.', answer: false, evidence: '고래는 젖을 먹여요.' };
  assert.match(picItemHtml(news, { mode: 'reveal', given: true }), /근거 문장: <mark>고래는 젖을 먹여요\.<\/mark>/);
});
test('정답 확인과 채점 줄', () => {
  assert.equal(picIsRight(photoQ, 1), true); assert.equal(picIsRight(photoQ, 0), false);
  assert.equal(picIsRight({ type: 'ox', answer: false }, false), true);
  assert.equal(picRowText(photoQ, 1), '물처럼 흐르는 것은? → 수돗물');
});
test('1학년 읽어 주기에 빈칸 문장도 넣는다', () => {
  const fill = { type: 'choice', q: '어울리는 말은?', fill: '펭귄이 ___ 걸어요.', options: ['뒤뚱뒤뚱', '훨훨'], answer: 0, explain: '…' };
  assert.match(picItemHtml(fill, { mode: 'solve', readAll: true }), /data-say="어울리는 말은\? 펭귄이 빈칸 걸어요\. 1번, 뒤뚱뒤뚱/);
});
