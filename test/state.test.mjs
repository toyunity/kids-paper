import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyState, parseSetup, addKid, hashPin, checkPin } from '../site/js/logic/state.js';

test('parseSetup', () => {
  assert.equal(parseSetup({ relay:'https://script.google.com/macros/s/x/exec', family:'우리집', code:'abcdefghijkl' }).ok, true);
  assert.equal(parseSetup({ relay:'http://x', family:'우리집', code:'abcdefghijkl' }).error, 'bad-relay');
  assert.equal(parseSetup({ relay:'https://x', family:'우리 집!', code:'abcdefghijkl' }).error, 'bad-family');
  assert.equal(parseSetup({ relay:'https://x', family:'우리집', code:'short' }).error, 'short-code');
});
test('addKid 기본값', () => {
  const s = addKid(emptyState(), { name:'하늘', level:'grade3' });
  const k = s.kids[0];
  assert.equal(k.id, '하늘'); assert.equal(k.input, 'pen'); assert.equal(k.recorder, 'german');
  assert.deepEqual(k.books.map(b => [b.id, b.title, b.weekdays.join('')]),
    [['kor','만점왕 국어','12345'], ['sci','과학 오투','135'], ['soc','한끝 사회','24']]);
  assert.deepEqual(addKid(emptyState(), { name:'바다', level:'preschool' }).kids[0].books, []);
  assert.deepEqual(addKid(emptyState(), { name:'구름', level:'grade1' }).kids[0].books.map(b => [b.id, b.title, b.weekdays.join('')]),
    [['kor','만점왕 국어','12345']]);
  assert.deepEqual(k.rewards, []);                                   // 리워드 기본값 없음
  assert.deepEqual(s.records['하늘'], { days:{}, stamps:[], drills:{}, reading:[] });
});
test('PIN', async () => {
  const s = { ...emptyState(), pinHash: await hashPin('1234') };
  assert.match(s.pinHash, /^[0-9a-f]{64}$/);
  assert.equal(await checkPin(s, '1234'), true); assert.equal(await checkPin(s, '0000'), false);
});
