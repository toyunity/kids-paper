// 날짜별 신문 고르기. 그날 신문이 없으면 비축 주제, 그것도 없으면 null(쉬는 날).
import { weekday } from './dates.js';
import { youtubeId } from '../ui/media.js';

export const SECTION_OF_DAY = { 1: ['뉴스'], 2: ['속담', '책', '위인'], 3: ['과학'], 4: ['뉴스'], 5: ['마음돌봄'] };   // 화요일은 속담·책·위인을 돌아가며 (2단계 4.3)

const dayNumber = date => { const [y, m, d] = date.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

export function issueFor(date, index) {
  if (!SECTION_OF_DAY[weekday(date)]) return null;
  if (index.issues.includes(date)) return { path: `content/issues/${date}.json` };
  if (!index.spares.length) return null;
  return { path: `content/spares/${index.spares[dayNumber(date) % index.spares.length]}.json` };
}

export function levelView(issue, level) {
  const { section, title, emoji, video, word, book = null, image = null } = issue;
  const { body, quiz, activities } = issue.levels[level];
  return { section, title, emoji, video, word, book, image, body, quiz, activities };
}

// 대표 그림: 영상 썸네일 → 사진 → 이모지 (2단계 4.6)
export function heroOf(v) {
  const id = v.video && youtubeId(v.video);
  if (id) return { kind: 'video', id };
  if (v.image) return { kind: 'image', ...v.image };
  return { kind: 'emoji', emoji: v.emoji };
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

// 오늘의 단어 한자 풀이: [{char:'累',hun:'여러',eum:'누',eumBase:'루'},{char:'積',hun:'쌓을',eum:'적'}] → { text: '累積', gloss: '累 여러 루(누) · 積 쌓을 적' }
export function hanjaOf(word) {
  const h = word?.hanja;
  if (!Array.isArray(h) || !h.length) return null;
  return { text: h.map(x => x.char).join(''), gloss: h.map(x => `${x.char} ${x.hun} ${x.eumBase ? `${x.eumBase}(${x.eum})` : x.eum}`).join(' · ') };
}
