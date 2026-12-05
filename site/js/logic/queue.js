// 드라이브에 올릴 목록. 같은 파일(kid+path)은 하나만 남긴다. 보낼 데이터는 보내는 순간에 읽는다.
export function enqueue(queue, item) {
  const i = queue.findIndex(q => q.kid === item.kid && q.path === item.path);
  return i < 0 ? [...queue, item] : queue.map((q, j) => (j === i ? item : q));
}

const DROP = ['bad-path', 'too-big', 'bad-request', 'restore-first'];   // 다시 보내도 안 되는 것: 그 항목만 버림

export async function flush(queue, send) {
  let rest = [...queue], sent = 0;
  const dropped = [], stop = stopped => ({ queue: rest, sent, stopped, dropped });
  while (rest.length) {
    let res;
    try { res = await send(rest[0]); } catch { return stop('offline'); }
    if (res?.ok) sent++;
    else if (res?.error === 'bad-code') return stop('bad-code');
    else if (DROP.includes(res?.error)) dropped.push({ ...rest[0], error: res.error });
    else return stop('offline');   // server 등: 나중에 다시
    rest = rest.slice(1);
  }
  return { queue: rest, sent, dropped };
}

// 항목 만들기. seq는 항목마다 새로 붙어서, 올리는 중에 같은 파일을 다시 넣으면 그 새 항목은 settle에서 남는다.
let n = 0;
const seq = () => `${Date.now().toString(36)}-${(n++).toString(36)}`;
export const stateItem = kid => ({ kid, path: 'state.json', mime: 'application/json', source: 'state', seq: seq() });
export const dayItem = (kid, date) => ({ kid, path: `${date}/day.json`, mime: 'application/json', source: 'day', ref: date, seq: seq() });
export const mediaItem = (kid, date, name, mime, key) => ({ kid, path: `${date}/${name}`, mime, source: 'media', ref: key, seq: seq() });

// 최신 목록에서 이번에 보냈거나 버린 항목(seq)만 뺀다
export const settle = (latest, doneSeqs) => latest.filter(i => !doneSeqs.has(i.seq));

export const toRequest = (item, family, encoding, data) => ({
  action: 'put', code: family.code, family: family.id, kid: item.kid, path: item.path, mime: item.mime, encoding, data,
});
