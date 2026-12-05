import test from 'node:test'; import assert from 'node:assert/strict';
import { booksFor, finishedTitles } from '../site/js/logic/books.js';

const b = (id, title, levels, textbook = null) => ({ id, title, levels, textbook });
test('booksFor: 그 학년 책, 교과서 책 먼저, 그다음 제목순', () => {
  const list = [b('1', '하늘 이야기', ['grade3']), b('2', '가나다', ['grade3']), b('3', '바다', ['grade3'], '3-1 국어 3단원'), b('4', '별', ['grade1']), b('5', '구름', ['grade1', 'grade3'])];
  assert.deepEqual(booksFor(list, 'grade3').map(x => x.id), ['3', '2', '5', '1']);
  assert.deepEqual(booksFor(list, 'grade1').map(x => x.id), ['5', '4']);
  assert.deepEqual(booksFor(list, 'preschool'), []);
  assert.deepEqual(booksFor(undefined, 'grade3'), []);
});
test('finishedTitles: 다 읽은 기록의 제목만', () => {
  const rec = { reading: [{ title: '가', finished: true }, { title: '나', finished: false, pages: 10 }, { title: '다', finished: true }] };
  assert.deepEqual([...finishedTitles(rec)].sort(), ['가', '다']);
  assert.equal(finishedTitles({}).size, 0);
});
