// 학습지 화면(구몬 대신): 하루 정한 장수만큼 한 장씩 풀고, 100 도장이 찍힐 때마다 저장한다.
// 3학년은 할 일 muldiv, 1학년은 calc 자리에 들어간다. 유아 셈하기와 구구단은 drill.js 그대로.
import { makeRng } from '../logic/drills.js';
import { makeSheet, mathAnswerOk, worksheetOf, recordSheet, sheetsDone, sheetDayDone, LEVEL_NAME } from '../logic/worksheet.js';
import { mountSheet } from '../ui/sheet.js';
import { renderMathItem, mathRowText } from '../ui/mathitem.js';
import { enqueueDay } from '../sync.js';

export function render(el, ctx) {
  const kid = ctx.kid;
  if (!kid || !['grade3', 'grade1'].includes(kid.level)) return ctx.go('#/');
  const date = ctx.params.date, taskId = kid.level === 'grade3' ? 'muldiv' : 'calc';
  const rng = makeRng(Date.now() % 2147483647);
  const rec = () => ctx.state.records[kid.id];
  const dayDone = () => sheetDayDone(rec(), date, taskId);

  const message = (title, more) => {
    el.innerHTML = `<header class="ws-top"><button type="button" id="ws-home">홈으로</button><h1>${title}</h1></header>
      <div class="sheet stack" style="margin:28px">${more ? '<button type="button" id="ws-more">한 장 더 풀기</button>' : ''}<button type="button" class="primary" id="ws-back">홈으로</button></div>`;
    el.querySelector('#ws-home').onclick = el.querySelector('#ws-back').onclick = () => ctx.go('#/');
    if (more) el.querySelector('#ws-more').onclick = () => sheet();
  };
  const next = () => (dayDone() ? message('오늘 학습지 끝! 도장판을 확인해요', false) : sheet());

  async function sheet() {
    const ws = worksheetOf(rec(), kid.level), n = sheetsDone(rec(), date);
    const head = !dayDone() && n < ws.perDay ? `오늘 ${ws.perDay}장 중 ${n + 1}장 · ${LEVEL_NAME[ws.level]}` : `한 장 더 · ${LEVEL_NAME[ws.level]}`;
    let markSaved;   // 도장이 찍히면 바로 저장. [다음 ▶]은 저장이 끝난 뒤 다음 장(또는 끝 화면)으로
    const saved = new Promise(r => { markSaved = r; });   // 도장과 같은 순간에 눌러도 기다릴 것이 있게 미리 만든다
    const result = await mountSheet(el, { items: makeSheet(ws, rng), head, render: renderMathItem, isRight: mathAnswerOk, rowText: mathRowText,
      onExit: () => ctx.go('#/'), onNext: () => saved.then(next) });
    const kidRec = recordSheet(rec(), kid.level, date, taskId, result, new Date().toISOString());
    markSaved(ctx.save(enqueueDay({ ...ctx.state, records: { ...ctx.state.records, [kid.id]: kidRec } }, kid.id, date)));
  }

  if (dayDone()) message('오늘 학습지를 다 했어요', true);
  else sheet();
}
