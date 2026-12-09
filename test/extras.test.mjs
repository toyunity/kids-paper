import test from 'node:test'; import assert from 'node:assert/strict';
import { reviewItems } from '../site/js/logic/extras.js';

test('토요일 복습', () => {
  const iss = { levels: { grade1: { quiz: [{ type:'ox' }, { type:'ox' }] }, preschool: { quiz: [{ type:'pick' }] } } };
  assert.equal(reviewItems([iss, iss], 'grade1').length, 4);
  assert.equal(reviewItems([iss], 'preschool').length, 0);
});
