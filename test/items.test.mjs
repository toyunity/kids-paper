import test from 'node:test'; import assert from 'node:assert/strict';
import { parseFrame, wordOptions } from '../site/js/ui/items.js';
import { makeRng } from '../site/js/logic/drills.js';
test('빈칸 풀이 읽기', () => {
  assert.deepEqual(parseFrame('어제 {238}번, 답은 {413}번입니다.'), [{ text: '어제 ' }, { blank: 238 }, { text: '번, 답은 ' }, { blank: 413 }, { text: '번입니다.' }]);
});
test('서술형 보기', () => {
  const item = { ask: '모두 몇 번', decoys: ['어제 238번', '오늘 175번'], unit: '번', unitDecoys: ['개', '명'] };
  const o = wordOptions(item, makeRng(1));
  assert.deepEqual([...o.asks].sort(), ['모두 몇 번', '어제 238번', '오늘 175번'].sort());
  assert.deepEqual([...o.units].sort(), ['개', '명', '번'].sort());
  assert.deepEqual(o.ops, ['+', '-', '×', '÷']);
});
