// 날짜별 신문 고르기. 그날 신문이 없으면 비축 주제, 그것도 없으면 null(쉬는 날).
import { weekday } from './dates.js';

export const SECTION_OF_DAY = { 1: '뉴스', 2: '속담', 3: '과학', 4: '뉴스', 5: '마음돌봄' };

const dayNumber = date => { const [y, m, d] = date.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

export function issueFor(date, index) {
  if (!SECTION_OF_DAY[weekday(date)]) return null;
  if (index.issues.includes(date)) return { path: `content/issues/${date}.json` };
  if (!index.spares.length) return null;
  return { path: `content/spares/${index.spares[dayNumber(date) % index.spares.length]}.json` };
}

export function levelView(issue, level) {
  const { section, title, emoji, video, word } = issue;
  const { body, quiz, activities } = issue.levels[level];
  return { section, title, emoji, video, word, body, quiz, activities };
}

// 신문 파일 가져오기 (브라우저용)
export async function getJson(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}
export const loadIndex = () => getJson('content/index.json');
export async function loadIssue(date, index) {
  const hit = issueFor(date, index ?? await loadIndex());
  return hit && getJson(hit.path);
}
