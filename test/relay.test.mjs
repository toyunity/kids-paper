import test from 'node:test'; import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { validateRequest, filePathFor } = createRequire(import.meta.url)('../relay/validate.js');

const codes = { '우리집': 'abcdefghijklmnop' };
const base = { action:'put', code:'abcdefghijklmnop', family:'우리집', kid:'하늘', path:'2027-01-11/paper-a1-p2.jpg', mime:'image/jpeg', encoding:'base64', data:'AAAA' };
test('요청 검증', () => {
  assert.equal(validateRequest(base, codes), null);
  assert.equal(validateRequest({ ...base, code:'wrong-code-xxxxx' }, codes), 'bad-code');
  assert.equal(validateRequest({ ...base, family:'남의집' }, codes), 'bad-code');
  assert.equal(validateRequest({ ...base, path:'../../x.jpg' }, codes), 'bad-path');
  assert.equal(validateRequest({ ...base, path:'2027-01-11/../x.jpg' }, codes), 'bad-path');
  assert.equal(validateRequest({ ...base, path:'2027-01-11/x.exe' }, codes), 'bad-path');
  assert.equal(validateRequest({ ...base, kid:'하늘/../' }, codes), 'bad-path');
  assert.equal(validateRequest({ ...base, data:'A'.repeat(8_000_001) }, codes), 'too-big');
  assert.equal(validateRequest({ ...base, action:'delete' }, codes), 'bad-request');
  assert.equal(validateRequest({ ...base, path:'state.json', encoding:'utf8', mime:'application/json' }, codes), null);
});
test('같은 활동은 같은 경로 (Review Focus 4)', () => {
  assert.deepEqual(filePathFor(base), ['키즈신문 기록','우리집','하늘','2027-01-11','paper-a1-p2.jpg']);
  assert.deepEqual(filePathFor({ ...base, path:'state.json' }), ['키즈신문 기록','우리집','하늘','state.json']);
});
test('요청 형식이 이상하면 bad-request', () => {
  assert.equal(validateRequest(null, codes), 'bad-request');
  assert.equal(validateRequest({ ...base, encoding: 'hex' }, codes), 'bad-request');
  assert.equal(validateRequest({ ...base, data: 42 }, codes), 'bad-request');
  assert.equal(validateRequest({ ...base, family: '__proto__', code: undefined }, codes), 'bad-code');
  assert.equal(validateRequest({ action: 'get', code: 'abcdefghijklmnop', family: '우리집', kid: '하늘', path: 'state.json' }, codes), null);
});
