import test from 'node:test'; import assert from 'node:assert/strict';
import { layoutCrossword, wordCells, checkCrossword, revealWord, syllableBank, clueOrder } from '../site/js/logic/crossword.js';

test('겹치는 글자로 이어 붙인다', () => {
  const L = layoutCrossword([{ answer: '한지', clue: '가' }, { answer: '지혜', clue: '나' }, { answer: '혜성', clue: '다' }]);
  assert.ok(L && L.rows <= 9 && L.cols <= 9);
  assert.deepEqual(L.words.map(w => w.dir), ['across', 'down', 'across']);
  for (const w of L.words) assert.equal(wordCells(w).map(([r, c]) => L.cells[r][c]).join(''), w.answer);
});
test('번호는 가로·세로 따로, 시작 칸이 위→아래, 왼→오른 차례', () => {
  const L = layoutCrossword([{ answer: '한지', clue: '가' }, { answer: '지혜', clue: '나' }, { answer: '혜성', clue: '다' }]);
  assert.deepEqual(L.words.map(w => `${w.dir}${w.no}`), ['across1', 'down1', 'across2']);
});
test('이을 수 없으면 null', () => assert.equal(layoutCrossword([{ answer: '사과', clue: '가' }, { answer: '포도', clue: '나' }]), null));
test('나란히 붙어 엉뚱한 낱말이 생기는 자리는 쓰지 않는다', () => {
  const L = layoutCrossword([{ answer: '가나다', clue: '가' }, { answer: '나라', clue: '나' }, { answer: '다리', clue: '다' }]);
  // 나라·다리가 모두 아래로 나란히 붙으면 '라리'가 생기므로 둘 중 하나는 놓을 수 없다
  if (L) for (let r = 0; r < L.rows; r++) for (let c = 0; c + 1 < L.cols; c++) {
    if (L.cells[r][c] && L.cells[r][c + 1]) assert.ok(L.words.some(w => w.dir === 'across' && w.row === r && c >= w.col && c + 1 < w.col + w.answer.length), `가로로 붙은 칸 (${r},${c})은 한 낱말 안이어야 함`);
  }
});
test('같은 입력이면 같은 배치', () => {
  const ws = [{ answer: '바다', clue: '가' }, { answer: '다리', clue: '나' }];
  assert.deepEqual(layoutCrossword(ws), layoutCrossword(ws));
});
test('9×9를 넘으면 null', () => {
  const ws = [{ answer: '가나다라', clue: '1' }, { answer: '라마바사', clue: '2' }, { answer: '사아자차', clue: '3' }, { answer: '차카타파', clue: '4' }];
  const L = layoutCrossword(ws);
  assert.ok(L === null || (L.rows <= 9 && L.cols <= 9));
});
test('겹친 칸이 틀리면 두 낱말 모두 틀리고, 정답 채우기로 끝낼 수 있다 (Review Focus 2)', () => {
  const L = layoutCrossword([{ answer: '한지', clue: '가' }, { answer: '지혜', clue: '나' }]);
  const g = L.cells.map(r => r.map(x => (x ? '가' : null)));
  assert.deepEqual(checkCrossword(L, g), [false, false]);
  const g1 = revealWord(L, g, 0);
  assert.deepEqual(checkCrossword(L, g1), [true, false]);
  assert.deepEqual(g[0][0], '가');   // 원래 grid는 그대로
  assert.deepEqual(checkCrossword(L, revealWord(L, g1, 1)), [true, true]);
});
test('글자 조각은 판의 서로 다른 글자이고 결정적', () => {
  const L = layoutCrossword([{ answer: '한지', clue: '가' }, { answer: '지혜', clue: '나' }]);
  assert.deepEqual([...syllableBank(L)].sort(), ['지', '한', '혜'].sort());
  assert.deepEqual(syllableBank(L), syllableBank(L));
});

test('열쇠 목록은 번호 차례 (놓인 차례가 아니라)', () => {
  const L = layoutCrossword([{ answer: '체온', clue: '가' }, { answer: '기온', clue: '나' }, { answer: '기름', clue: '다' }]);
  for (const dir of ['across', 'down']) {
    const ks = clueOrder(L, dir);
    assert.deepEqual(ks.map(k => L.words[k].no), ks.map((_, i) => i + 1));
    assert.ok(ks.every(k => L.words[k].dir === dir));
  }
  assert.equal(clueOrder(L, 'across').length + clueOrder(L, 'down').length, 3);
});
