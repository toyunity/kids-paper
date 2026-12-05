import test from 'node:test'; import assert from 'node:assert/strict';
import { exportBackup, importBackup } from '../site/js/logic/backup.js';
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
