// 앱 책장: 쪽 넘기기, 아이마다 책갈피, 그날 읽은 쪽 범위를 독서 기록으로 (2단계 4.8). 입력을 바꾸지 않는다.
export const READ_MIN_PAGES = 5;   // 그날 이만큼 읽거나 끝까지 읽으면 '책 읽기' 할 일을 한 것으로 본다

export const flatPages = book => (book?.chapters ?? []).flatMap((c, chapter) => c.pages.map(p => ({ chapter, chapterTitle: c.title, ...p })));
export const bookmarkOf = (kidRec, id) => kidRec?.bookmarks?.[id]?.page ?? 0;

// page: 방금 펼친 쪽(0부터). 그날 그 책의 기록 하나를 만들거나 넓힌다(쪽 번호는 1부터).
export function turnPage(kidRec, date, book, page, at) {
  const total = flatPages(book).length, n = page + 1, last = page === total - 1;
  const i = kidRec.reading.findIndex(r => r.date === date && r.library === book.id);
  const old = i < 0 ? null : kidRec.reading[i];
  const from = Math.min(old?.from ?? n, n), to = Math.max(old?.to ?? n, n);
  const finished = !!old?.finished || last;
  const bonus = finished && !old?.finished && !kidRec.reading.some(r => r !== old && r.finished && r.title === book.title);
  const entry = { date, title: book.title, library: book.id, from, to, pages: to - from + 1, finished, ...(old?.bonus || bonus ? { bonus: true } : {}) };
  const reading = i < 0 ? [...kidRec.reading, entry] : kidRec.reading.map((r, j) => (j === i ? entry : r));
  return { kidRec: { ...kidRec, reading, bookmarks: { ...kidRec.bookmarks, [book.id]: { page, at } } }, done: entry.pages >= READ_MIN_PAGES || finished, bonus };
}
