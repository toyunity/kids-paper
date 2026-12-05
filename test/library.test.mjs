import test from 'node:test'; import assert from 'node:assert/strict';
import { READ_MIN_PAGES, flatPages, bookmarkOf, turnPage } from '../site/js/logic/library.js';

const book = { id: 'l-1', title: '세종대왕', chapters: [
  { title: '어린 시절', pages: [{ text: '1' }, { text: '2', emoji: '📚' }, { text: '3' }] },
  { title: '한글', pages: [{ text: '4' }, { text: '5' }, { text: '6' }] },
] };
const fresh = () => ({ days: {}, stamps: [], drills: {}, reading: [], bookmarks: {} });
const read = (rec, date, pages, b = book) => pages.reduce((acc, p) => turnPage(acc.kidRec, date, b, p, `${date}T10:0${p}:00Z`), { kidRec: rec });

test('flatPages: 장을 펼쳐 쪽 목록으로', () => {
  const pages = flatPages(book);
  assert.equal(pages.length, 6);
  assert.deepEqual(pages[1], { chapter: 0, chapterTitle: '어린 시절', text: '2', emoji: '📚' });
  assert.equal(pages[3].chapter, 1); assert.equal(pages[3].chapterTitle, '한글');
});
test('bookmarkOf: 없으면 0, 옛 기록(bookmarks 없음)도 0', () => {
  assert.equal(bookmarkOf({}, 'l-1'), 0);
  assert.equal(bookmarkOf(fresh(), 'l-1'), 0);
  assert.equal(bookmarkOf(turnPage(fresh(), '2026-12-08', book, 3, 'x').kidRec, 'l-1'), 3);
});
test('turnPage: 같은 날 이어 읽으면 기록 하나, 5쪽이면 done', () => {
  assert.equal(READ_MIN_PAGES, 5);
  const r4 = read(fresh(), '2026-12-08', [0, 1, 2, 3]);
  assert.equal(r4.done, false);
  const r = turnPage(r4.kidRec, '2026-12-08', book, 4, 't');
  assert.equal(r.done, true); assert.equal(r.bonus, false);
  assert.equal(r.kidRec.reading.length, 1);
  assert.deepEqual(r.kidRec.reading[0], { date: '2026-12-08', title: '세종대왕', library: 'l-1', from: 1, to: 5, pages: 5, finished: false });
  assert.deepEqual(r.kidRec.bookmarks['l-1'], { page: 4, at: 't' });
});
test('turnPage: 다음 날은 새 기록, 마지막 쪽이면 다 읽음과 보너스(처음 한 번만)', () => {
  const day1 = read(fresh(), '2026-12-08', [0, 1, 2, 3, 4]);
  const day2 = turnPage(day1.kidRec, '2026-12-09', book, 5, 't');
  assert.equal(day2.kidRec.reading.length, 2);
  assert.deepEqual(day2.kidRec.reading[1], { date: '2026-12-09', title: '세종대왕', library: 'l-1', from: 6, to: 6, pages: 1, finished: true, bonus: true });
  assert.equal(day2.done, true); assert.equal(day2.bonus, true);
  const again = turnPage(day2.kidRec, '2026-12-09', book, 5, 't2');   // 마지막 쪽을 또 봐도 보너스는 한 번
  assert.equal(again.bonus, false); assert.equal(again.kidRec.reading.length, 2);
  const reread = read(again.kidRec, '2026-12-20', [0, 1, 2, 3, 4, 5]);   // 같은 제목을 다시 끝까지
  assert.equal(reread.bonus, false); assert.equal(reread.kidRec.reading.at(-1).finished, true);
  assert.equal(reread.kidRec.reading.at(-1).bonus, undefined);
});
test('turnPage: 같은 날 다른 책은 따로, 입력은 그대로', () => {
  const other = { ...book, id: 'l-2', title: '장영실' };
  const rec = fresh(), frozen = JSON.stringify(rec);
  const a = turnPage(rec, '2026-12-08', book, 0, 't');
  const b = turnPage(a.kidRec, '2026-12-08', other, 0, 't');
  assert.equal(b.kidRec.reading.length, 2);
  assert.equal(JSON.stringify(rec), frozen);
  const old = { days: {}, stamps: [], drills: {}, reading: [] };   // bookmarks 없는 옛 기록
  assert.deepEqual(turnPage(old, '2026-12-08', book, 2, 't').kidRec.bookmarks, { 'l-1': { page: 2, at: 't' } });
});
