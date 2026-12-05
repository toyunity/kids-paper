// 토요일 복습: 그 주 월~금 신문의 퀴즈와 그 주에 틀린 교과 문제를 다시 푼다. 만점이면 보너스 도장 후보.
import { reviewItems } from '../logic/extras.js';
import { reviewStudyItems } from '../logic/study.js';
import { issueFor, loadIndex, getJson } from '../logic/content.js';
import { addDays } from '../logic/dates.js';
import { mountQuiz } from '../ui/quiz.js';
import { wireSay } from '../ui/media.js';
import { complete } from '../ui/complete.js';
import { esc } from '../ui/dom.js';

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

  page.innerHTML = `<section class="sheet quiz"><h2>이번 주 신문, 기억나요?</h2></section><p class="fb" id="msg" aria-live="polite"></p>`;
  mountQuiz(page.querySelector('.quiz'), items, {
    onWrong: (q, i, qi) => {
      qi.querySelector(`[data-v="${q.type === 'ox' ? (q.answer ? 1 : 0) : q.answer}"]`)?.classList.add('right');
      const hint = qi.querySelector('.hint-box');
      hint.hidden = false;
      hint.innerHTML = q.evidence ? `<span>근거 문장: <mark>${esc(q.evidence)}</mark></span>` : `<span>풀이: ${esc(q.explain)}</span>`;
    },
    onGraded: async ({ correct, total }) => {
      const perfect = correct === total;
      const ok = await complete(ctx, date, 'review', { correct, total, perfect });
      page.querySelector('#msg').textContent = !ok ? '저장하지 못했어요. 부모님께 알려 주세요.'
        : perfect ? '만점! 부모님께 보너스 도장을 받을 수 있어요.' : '잘했어요! 틀린 문제는 근거 문장이나 풀이를 다시 읽어 봐요.';
    },
  });
  wireSay(wrap);
}
