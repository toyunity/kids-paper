import test from 'node:test'; import assert from 'node:assert/strict';
import { eul } from '../site/js/ui/dom.js';

test('받침에 맞는 조사', () => {
  assert.equal(eul('바다'), '를'); assert.equal(eul('하늘'), '을'); assert.equal(eul('별'), '을'); assert.equal(eul('Sky'), '을(를)');
});
