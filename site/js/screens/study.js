// 교과 문제: 홈의 과목 칸(?s=국어)이면 그 과목만 풀고 study:<과목>으로, 과목이 없으면(예전 기록·인터넷 없음 한 칸) 그날 전체를 study로 저장한다.
// 지난 신문·문제에서 연 연습(?practice=1)은 채점·고치기만 하고 기록·도장·복습에는 넣지 않는다.
// 학습지 틀(그림 학습지 스펙 5.1)로 한 문제씩 풀고 한 장 채점 → 고쳐서 100점. 기록은 처음 푼 결과, 1학년은 보기까지 읽어 준다.
import { loadProblems, studyFor } from '../logic/study.js';
import { mountSheet } from '../ui/sheet.js';
import { renderPicItem, picIsRight, picRowText } from '../ui/picitem.js';
import { complete } from '../ui/complete.js';
import { esc } from '../ui/dom.js';

export async function render(el, ctx) {
  const date = ctx.params.date, subj = ctx.params.s, kid = ctx.kid, practice = !!ctx.params.practice, wrap = document.createElement('div');
  const title = subj ? `${subj} 문제` : '교과 문제', [back, backLabel] = practice ? ['#/past', '목록으로'] : ['#/', '홈으로'];
  wrap.innerHTML = `<header class="topbar"><button id="home">${backLabel}</button><h1 style="font-size:28px">${esc(title)}</h1><span></span></header><div class="page"><p>문제를 가져오고 있어요…</p></div>`;
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go(back);
  const page = wrap.querySelector('.page');
  const file = await loadProblems(date);
  if (!wrap.isConnected) return;
  if (file === undefined) return void (page.innerHTML = '<p>문제를 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  const items = studyFor(file, kid.level, date)?.filter(q => !subj || q.subject === subj);
  if (!items?.length) return void (page.innerHTML = `<p>이날은 ${esc(title)}가 없어요.</p>`);

  let markSaved;   // 100 도장 때 바로 저장, [다음 ▶]은 저장이 끝난 뒤 끝 문구로
  const saved = new Promise(r => { markSaved = r; });
  const finish = (ok, { correct, total }) => {
    page.innerHTML = `<p class="fb">${!ok ? '저장하지 못했어요. 부모님께 알려 주세요.' : correct === total ? '다 맞혔어요!' : practice ? '잘했어요! 다시 풀어 보니 더 잘 기억나요.' : '잘했어요! 틀린 문제는 토요일 복습에 다시 나와요.'}</p><button type="button" class="primary" id="back">${backLabel}</button>`;
    page.querySelector('#back').onclick = () => ctx.go(back);
    el.replaceChildren(wrap);
  };
  const result = await mountSheet(el, { items, head: subj ? `<span class="subj">${esc(subj)}</span>` : esc(title),
    render: (box, q, c) => renderPicItem(box, q, { ...c, readAll: kid.level === 'grade1' }), isRight: picIsRight, rowText: picRowText,
    onExit: () => ctx.go(back), onNext: () => saved.then(ok => finish(ok, result)) });
  markSaved(practice || complete(ctx, date, subj ? `study:${subj}` : 'study', { correct: result.correct, total: result.total, wrong: result.wrong.map(i => items[i]) }));
}
