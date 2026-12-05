// 앱 상태 모양과 가족 설정. 순수 함수만 둔다(Node 테스트 대상).
import { defaultSchedule } from './schedule.js';
export const NAME_RE = /^[A-Za-z0-9가-힣_-]{1,20}$/;   // 중계 스크립트와 같은 규칙
export const LEVELS = ['grade3', 'grade1', 'preschool'];
export const LEVEL_LABEL = { grade3: '3학년', grade1: '1학년', preschool: '유아' };

export function emptyState() {
  return { version: 1, appName: '우리 신문', family: null, pinHash: null, kids: [], deviceKids: [], records: {}, queue: [] };
}

export function parseSetup({ relay = '', family = '', code = '' } = {}) {
  if (!/^https:\/\/\S+$/.test(relay)) return { ok: false, error: 'bad-relay' };
  if (!NAME_RE.test(family)) return { ok: false, error: 'bad-family' };
  if (code.length < 12) return { ok: false, error: 'short-code' };
  return { ok: true, family: { id: family, relayUrl: relay, code } };
}

const book = (id, title, weekdays) => ({ id, title, weekdays, from: null, to: null, start: null, end: null, doneTo: 0 });
const BOOKS = {
  grade3: () => [book('kor', '만점왕 국어', [1, 2, 3, 4, 5]), book('sci', '과학 오투', [1, 3, 5]), book('soc', '한끝 사회', [2, 4])],
  grade1: () => [book('kor', '만점왕 국어', [1, 2, 3, 4, 5])],
  preschool: () => [],
};

export function addKid(state, { name, level }) {
  const kid = { id: name, name, level, input: 'pen', recorder: 'german', schedule: defaultSchedule(level), books: BOOKS[level](), rewards: [] };
  return {
    ...state,
    kids: [...state.kids, kid],
    records: { ...state.records, [name]: { days: {}, stamps: [], drills: {}, reading: [] } },
  };
}

export async function hashPin(pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function checkPin(state, pin) {
  return !!state.pinHash && (await hashPin(pin)) === state.pinHash;
}
