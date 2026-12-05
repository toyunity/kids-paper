import test from 'node:test'; import assert from 'node:assert/strict';
import { acceptPointer } from '../site/js/ui/pad.js';
test('펜슬을 쓰면 손바닥 터치 무시', () => {
  assert.equal(acceptPointer('touch', false), true);   // 펜슬을 쓰기 전에는 손가락도 됨
  assert.equal(acceptPointer('pen', true), true);
  assert.equal(acceptPointer('touch', true), false);
  assert.equal(acceptPointer('mouse', true), true);
});
