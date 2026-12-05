// 할 일 마치기: 미디어 저장 → 완료 기록 → 올리기 대기 → 저장
import { doneTask } from '../logic/stamps.js';
import { putMedia } from '../store.js';
import { enqueueDay, enqueueMedia } from '../sync.js';

export async function complete(ctx, date, taskId, data, media = [], kidRec = ctx.state.records[ctx.kid.id]) {
  const kid = ctx.kid.id;
  let st = ctx.state;
  for (const m of media) {
    const key = await putMedia(kid, date, m.name, m.blob);
    st = enqueueMedia(st, kid, date, m.name, m.blob.type, key);
  }
  st = { ...st, records: { ...st.records, [kid]: doneTask(kidRec, date, taskId, data, new Date().toISOString()) } };
  return ctx.save(enqueueDay(st, kid, date));
}

// [다 했어요] 버튼: check()가 { text, at }을 돌려주면 안내하고 멈춤. run()이 true면 홈으로.
export function wireDone(root, ctx, check, run) {
  const btn = root.querySelector('#done'), msg = root.querySelector('#msg');
  btn.onclick = async () => {
    const problem = check();
    if (problem) { msg.textContent = problem.text; root.querySelector(problem.at)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    btn.disabled = true; msg.textContent = '저장하고 있어요…';
    try {
      if (await run()) return ctx.go('#/');
    } catch (e) { console.error(e); }
    btn.disabled = false; msg.textContent = '저장하지 못했어요. 부모님께 알려 주세요.';
  };
}
