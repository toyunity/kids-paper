// 백업 파일: 가족 코드·PIN·올릴 목록·동기화 상태는 넣지 않는다. 복원할 때 그 기기의 것을 그대로 둔다.
const VERSION = 1;

export function exportBackup(state) {
  const { queue, pinHash, family, driveSeen, sync, ...rest } = state;
  return JSON.stringify({ ...rest, family: family && { id: family.id, relayUrl: family.relayUrl }, exportedAt: new Date().toISOString() });
}

export function importBackup(text, current) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'bad-json' }; }
  if (data?.version !== VERSION || !Array.isArray(data.kids) || !data.records) return { ok: false, error: 'bad-version' };
  const { exportedAt, family, ...rest } = data;
  const ids = rest.kids.map(k => k.id);
  const mine = (current.deviceKids ?? []).filter(id => ids.includes(id));
  return { ok: true, state: {
    ...rest,
    family: current.family, pinHash: current.pinHash, queue: current.queue ?? [],
    driveSeen: [...new Set([...(current.driveSeen ?? []), ...ids])],   // 고른 기록이므로 이 아이들은 드라이브에 올려도 된다
    deviceKids: mine.length ? mine : (rest.deviceKids ?? ids).filter(id => ids.includes(id)),
  } };
}
