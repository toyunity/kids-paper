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
    records: { ...state.records, [name]: { days: {}, stamps: [], drills: {}, reading: [], bookmarks: {} } },
  };
}

// 부모 화면 '아이 설정': 이 기기에 아이 넣기·이름 바꾸기·빼기. 기록(records)은 지우지 않는다.
const onDevice = (state, name, except) => state.deviceKids.some(id => id !== except && (id === name || state.kids.find(k => k.id === id)?.name === name));

export function addKidToDevice(state, { name, level }) {
  if (!NAME_RE.test(name ?? '')) return { ok: false, error: 'bad-name' };
  if (onDevice(state, name)) return { ok: false, error: 'on-device' };
  const known = state.kids.some(k => k.id === name);   // 예전에 이 기기에서 뺀 아이: 기록과 설정 그대로
  const next = known ? state : addKid(state, { name, level });
  // 새로 만든 아이: 드라이브 확인 표시를 지워, 드라이브에 기록이 있으면 덮어쓰지 않고 [드라이브에서 복원]을 먼저 안내받게 한다
  const driveSeen = known ? next.driveSeen : (next.driveSeen ?? []).filter(id => id !== name);
  return { ok: true, state: { ...next, deviceKids: [...next.deviceKids, name], ...(driveSeen ? { driveSeen } : {}) } };
}

export function renameKid(state, id, name) {
  if (!NAME_RE.test(name ?? '')) return { ok: false, error: 'bad-name' };
  if (onDevice(state, name, id)) return { ok: false, error: 'on-device' };
  return { ok: true, state: { ...state, kids: state.kids.map(k => (k.id === id ? { ...k, name } : k)) } };   // id는 기록·드라이브 폴더 이름이라 그대로
}

export function removeFromDevice(state, id) {
  if (state.deviceKids.length <= 1) return { ok: false, error: 'last' };
  return { ok: true, state: { ...state, deviceKids: state.deviceKids.filter(x => x !== id) } };
}

export async function hashPin(pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function checkPin(state, pin) {
  return !!state.pinHash && (await hashPin(pin)) === state.pinHash;
}

// 어느 화면을 보여 줄지. 설정을 마친 기기에서 설정 링크를 열면 PIN 화면으로 보낸다(가족 설정을 몰래 바꾸지 못하게).
export function screenFor(state, name, hasKid) {
  if (!(state.family && state.pinHash && state.deviceKids.length)) return 'setup';
  if (name === 'setup') return 'parent';
  return !hasKid && name !== 'kids' && name !== 'parent' ? 'kids' : name;
}

// 붙여 넣은 설정 링크(전체 주소) 읽기
export function setupFromLink(text) {
  let hash;
  try { hash = new URL(String(text).trim()).hash; } catch { return { ok: false, error: 'bad-link' }; }
  if (!hash.startsWith('#/setup?')) return { ok: false, error: 'bad-link' };
  return parseSetup(Object.fromEntries(new URLSearchParams(hash.slice('#/setup?'.length))));
}
