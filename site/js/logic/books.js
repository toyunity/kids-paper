// 추천 도서 (2단계 4.2, 4.5): 그 학년 책, 교과서 수록 책 먼저.
import { getJson } from './content.js';

export const booksFor = (list, level) => (list ?? []).filter(b => b.levels?.includes(level))
  .sort((a, b) => (!!b.textbook - !!a.textbook) || a.title.localeCompare(b.title, 'ko'));
export const finishedTitles = kidRec => new Set((kidRec?.reading ?? []).filter(r => r.finished).map(r => r.title));

// 목록을 못 가져오면(인터넷 없음, 아직 없음) 빈 목록
export const loadBooks = () => getJson('content/books.json').then(d => d.books ?? [], () => []);
