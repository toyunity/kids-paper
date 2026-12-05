import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyState, parseSetup, addKid, hashPin, checkPin, addKidToDevice, renameKid, removeFromDevice } from '../site/js/logic/state.js';

test('parseSetup', () => {
  assert.equal(parseSetup({ relay:'https://script.google.com/macros/s/x/exec', family:'우리집', code:'abcdefghijkl' }).ok, true);
  assert.equal(parseSetup({ relay:'http://x', family:'우리집', code:'abcdefghijkl' }).error, 'bad-relay');
  assert.equal(parseSetup({ relay:'https://x', family:'우리 집!', code:'abcdefghijkl' }).error, 'bad-family');
  assert.equal(parseSetup({ relay:'https://x', family:'우리집', code:'short' }).error, 'short-code');
});
test('addKid 기본값', () => {
  const s = addKid(emptyState(), { name:'하늘', level:'grade3' });
  const k = s.kids[0];
  assert.equal(k.id, '하늘'); assert.equal(k.input, 'pen'); assert.equal(k.recorder, 'german');
  assert.deepEqual(k.books.map(b => [b.id, b.title, b.weekdays.join('')]),
    [['kor','만점왕 국어','12345'], ['sci','과학 오투','135'], ['soc','한끝 사회','24']]);
  assert.deepEqual(addKid(emptyState(), { name:'바다', level:'preschool' }).kids[0].books, []);
  assert.deepEqual(addKid(emptyState(), { name:'구름', level:'grade1' }).kids[0].books.map(b => [b.id, b.title, b.weekdays.join('')]),
    [['kor','만점왕 국어','12345']]);
  assert.deepEqual(k.rewards, []);                                   // 리워드 기본값 없음
  assert.deepEqual(s.records['하늘'], { days:{}, stamps:[], drills:{}, reading:[], bookmarks:{} });
});
test('PIN', async () => {
  const s = { ...emptyState(), pinHash: await hashPin('1234') };
  assert.match(s.pinHash, /^[0-9a-f]{64}$/);
  assert.equal(await checkPin(s, '1234'), true); assert.equal(await checkPin(s, '0000'), false);
});

import { screenFor, setupFromLink } from '../site/js/logic/state.js';
test('설정을 마친 기기에서 설정 링크는 PIN 화면으로', () => {
  const ready = { family: { id: '우리집' }, pinHash: 'h', deviceKids: ['하늘'] };
  assert.equal(screenFor(ready, 'setup', true), 'parent');
  assert.equal(screenFor(ready, 'setup', false), 'parent');
  assert.equal(screenFor(ready, 'home', true), 'home');
  assert.equal(screenFor(ready, 'home', false), 'kids');
  assert.equal(screenFor(ready, 'parent', false), 'parent');
  assert.equal(screenFor({ ...ready, deviceKids: [] }, 'home', false), 'setup');
});
test('붙여 넣은 설정 링크 읽기', () => {
  const r = setupFromLink(' https://example.github.io/kids-paper/#/setup?relay=https%3A%2F%2Fscript.google.com%2Fx&family=%EC%9A%B0%EB%A6%AC%EC%A7%91&code=abcdefghijklmnop ');
  assert.equal(r.ok, true); assert.equal(r.family.id, '우리집'); assert.equal(r.family.code, 'abcdefghijklmnop');
  assert.equal(setupFromLink('설정 링크 아님').error, 'bad-link');
  assert.equal(setupFromLink('https://x/#/setup?relay=http%3A%2F%2Fx&family=a&code=abcdefghijklmnop').error, 'bad-relay');
});

test('아이 추가: 새 아이, 이미 이 기기에 있음, 예전에 뺀 아이는 기록 그대로', () => {
  const r = addKidToDevice(emptyState(), { name: '하늘', level: 'grade3' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.deviceKids, ['하늘']); assert.equal(r.state.kids[0].level, 'grade3'); assert.ok(r.state.records['하늘']);
  assert.equal(addKidToDevice(r.state, { name: '하늘', level: 'grade1' }).error, 'on-device');
  assert.equal(addKidToDevice(r.state, { name: '하 늘!', level: 'grade1' }).error, 'bad-name');
  const withStamps = { ...r.state, records: { 하늘: { ...r.state.records['하늘'], stamps: [{ date: '2026-12-07', kind: 'day' }] } } };
  const out = removeFromDevice({ ...withStamps, deviceKids: ['하늘', '바다'] }, '하늘').state;
  const back = addKidToDevice(out, { name: '하늘', level: 'preschool' });
  assert.equal(back.ok, true);
  assert.equal(back.state.records['하늘'].stamps.length, 1);   // 기록 유지
  assert.equal(back.state.kids.filter(k => k.id === '하늘').length, 1);   // 두 번 생기지 않음
  assert.equal(back.state.kids.find(k => k.id === '하늘').level, 'grade3');   // 예전 설정 그대로
});
test('이름 바꾸기: id와 기록은 그대로, 같은 이름은 안 됨', () => {
  let s = addKidToDevice(emptyState(), { name: '하늘', level: 'grade3' }).state;
  s = addKidToDevice(s, { name: '바다', level: 'grade1' }).state;
  const before = structuredClone(s);
  const r = renameKid(s, '하늘', '구름');
  assert.equal(r.ok, true);
  const k = r.state.kids.find(x => x.id === '하늘');
  assert.equal(k.name, '구름'); assert.ok(r.state.records['하늘']); assert.deepEqual(r.state.deviceKids, ['하늘', '바다']);
  assert.equal(renameKid(s, '하늘', '바다').error, 'on-device');
  assert.equal(renameKid(s, '하늘', '').error, 'bad-name');
  assert.equal(addKidToDevice(r.state, { name: '구름', level: 'grade1' }).error, 'on-device');   // 보이는 이름도 겹치면 안 됨
  assert.deepEqual(s, before);   // 입력을 바꾸지 않음
});
test('이 기기에서 빼기: 기록은 남고, 마지막 아이는 못 뺌', () => {
  let s = addKidToDevice(emptyState(), { name: '하늘', level: 'grade3' }).state;
  s = addKidToDevice(s, { name: '바다', level: 'grade1' }).state;
  const r = removeFromDevice(s, '하늘');
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.deviceKids, ['바다']); assert.ok(r.state.kids.some(k => k.id === '하늘')); assert.ok(r.state.records['하늘']);
  assert.equal(removeFromDevice(r.state, '바다').error, 'last');
});
test('새로 만든 아이는 드라이브 확인 표시를 지워 [드라이브에서 복원] 안내를 다시 받음', () => {
  const s = { ...addKidToDevice(emptyState(), { name: '바다', level: 'grade1' }).state, driveSeen: ['바다', '하늘'] };   // 하늘은 기록이 사라진 채 확인 표시만 남음
  const r = addKidToDevice(s, { name: '하늘', level: 'grade3' });
  assert.deepEqual(r.state.driveSeen, ['바다']);
  const kept = addKidToDevice({ ...r.state, driveSeen: ['바다', '하늘'], deviceKids: ['바다'] }, { name: '하늘', level: 'grade3' });   // 이 기기에 기록이 있는 아이는 그대로
  assert.deepEqual(kept.state.driveSeen, ['바다', '하늘']);
});
