import test from 'node:test'; import assert from 'node:assert/strict';
import { exportBackup, importBackup, restoreKid } from '../site/js/logic/backup.js';
import { emptyState, addKid } from '../site/js/logic/state.js';
test('백업에는 가족 코드가 없음', () => {
  const s = { ...emptyState(), family: { id:'우리집', relayUrl:'https://x', code:'SECRET-CODE-123' } };
  assert.ok(!exportBackup(s).includes('SECRET-CODE-123'));
  assert.ok(!exportBackup(s).includes('"queue"'));
});
test('복원은 지금 기기의 가족 코드를 유지', () => {
  const cur = { ...emptyState(), family: { id:'우리집', relayUrl:'https://x', code:'KEEP-THIS-CODE' } };
  const r = importBackup(exportBackup(addKid(emptyState(), { name:'하늘', level:'grade3' })), cur);
  assert.equal(r.ok, true); assert.equal(r.state.family.code, 'KEEP-THIS-CODE'); assert.equal(r.state.kids[0].id, '하늘');
  assert.equal(importBackup('{', cur).error, 'bad-json');
  assert.equal(importBackup('{"version":99}', cur).error, 'bad-version');
});
test('드라이브 확인 표시는 기기 것: 백업에 넣지 않고, 복원하면 가져온 아이를 확인한 것으로', () => {
  const s = { ...addKid(emptyState(), { name:'하늘', level:'grade3' }), driveSeen: ['하늘'], sync: { status: 'ok' } };
  assert.ok(!exportBackup(s).includes('driveSeen')); assert.ok(!exportBackup(s).includes('"sync"'));
  const r = importBackup(exportBackup(s), { ...emptyState(), driveSeen: ['바다'] });
  assert.deepEqual(r.state.driveSeen.sort(), ['바다', '하늘']);
});
test('드라이브 복원은 고른 아이만 바꾸고 이 기기의 다른 아이 기록은 그대로', () => {
  const b = { ...addKid(emptyState(), { name:'하늘', level:'grade3' }), deviceKids: ['하늘'], driveSeen: ['하늘'] };
  b.records['하늘'].stamps = [1, 2, 3, 4, 5].map(i => ({ date: `2026-12-0${i}`, kind: 'day' }));
  const withBada = { ...addKid(b, { name:'바다', level:'grade1' }), deviceKids: ['하늘', '바다'] };   // 이 기기에 바다를 새로 넣음
  const a = addKid(emptyState(), { name:'바다', level:'grade1' });   // 다른 태블릿: 바다 하나뿐
  a.records['바다'].stamps = [{ date: '2026-12-01', kind: 'day' }];
  const r = restoreKid(exportBackup(a), withBada, '바다');
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.records['하늘'], b.records['하늘']);   // 하늘 기록 그대로
  assert.equal(r.state.records['바다'].stamps.length, 1);
  assert.deepEqual(r.state.deviceKids, ['하늘', '바다']); assert.equal(r.state.kids.length, 2);
  assert.deepEqual(r.state.driveSeen.sort(), ['바다', '하늘']);
  const stale = addKid(addKid(emptyState(), { name:'하늘', level:'grade3' }), { name:'바다', level:'grade1' });   // 두 아이가 다 든 옛 기록
  const r2 = restoreKid(exportBackup(stale), withBada, '바다');
  assert.equal(r2.state.records['하늘'].stamps.length, 5);   // 옛 하늘 기록으로 덮지 않음
  assert.equal(restoreKid(exportBackup(a), withBada, '구름').error, 'not-in-backup');
  assert.equal(restoreKid('{', withBada, '바다').error, 'bad-json');
});
