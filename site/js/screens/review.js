// 토요일 복습: 그 주 월~금 신문의 퀴즈와 그 주에 틀린 교과 문제를 학습지 틀(그림 학습지 스펙 8.2)로 다시 푼다. 만점이면 보너스 도장 후보.
// 고치기 두 번째에 신문 문제는 근거 문장, 교과 문제는 풀이를 보여 준다(ui/picitem.js).
import { reviewItems } from '../logic/extras.js';
import { reviewStudyItems } from '../logic/study.js';
import { issueFor, loadIndex, getJson } from '../logic/content.js';
import { addDays } from '../logic/dates.js';
import { mountSheet } from '../ui/sheet.js';
import { renderPicItem, picIsRight, picRowText } from '../ui/picitem.js';
import { complete } from '../ui/complete.js';

export async function render(el, ctx) {
  const date = ctx.params.date, wrap = document.createElement('div');
  wrap.innerHTML = '<header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">복습 퀴즈</h1><span></span></header><div class="page"><p>이번 주 신문을 모으고 있어요…</p></div>';
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go('#/');
  const page = wrap.querySelector('.page');
  let items;
  try {
    const index = await loadIndex();
    const days = [-5, -4, -3, -2, -1].map(k => addDays(date, k));
    const paths = [...new Set(days.map(d => issueFor(d, index)?.path).filter(Boolean))];
    items = [...reviewItems(await Promise.all(paths.map(getJson)), ctx.kid.level), ...reviewStudyItems(ctx.state.records[ctx.kid.id], days)];
  } catch (e) {
    console.error(e);
    return void (page.innerHTML = '<p>신문을 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  }
  if (!wrap.isConnected) return;
  if (!items.length) return void (page.innerHTML = '<p>이번 주에는 복습할 문제가 없어요.</p>');

  let markSaved;   // 100 도장 때 바로 저장, [다음 ▶]은 저장이 끝난 뒤 끝 문구로
  const saved = new Promise(r => { markSaved = r; });
  const result = await mountSheet(el, { items, head: '이번 주 복습',
    render: (box, q, c) => renderPicItem(box, q, { ...c, readAll: ctx.kid.level === 'grade1' }), isRight: picIsRight, rowText: picRowText,
    onExit: () => ctx.go('#/'),
    onNext: () => saved.then(ok => {
      page.innerHTML = `<p class="fb">${!ok ? '저장하지 못했어요. 부모님께 알려 주세요.'
        : result.correct === result.total ? '만점! 부모님께 보너스 도장을 받을 수 있어요.' : '잘했어요! 틀린 문제는 근거 문장이나 풀이를 다시 읽어 봐요.'}</p><button type="button" class="primary" id="back">홈으로</button>`;
      page.querySelector('#back').onclick = () => ctx.go('#/');
      el.replaceChildren(wrap);
    }) });
  const { correct, total } = result;
  markSaved(complete(ctx, date, 'review', { correct, total, perfect: correct === total }));
}
