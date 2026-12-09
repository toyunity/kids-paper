// 교과 문제: 홈의 과목 칸(?s=국어)이면 그 과목만 풀고 study:<과목>으로, 과목이 없으면(예전 기록·인터넷 없음 한 칸) 그날 전체를 study로 저장한다.
// 틀리면 풀이를 보여 주고, 1학년은 보기까지 읽어 준다.
import { loadProblems, studyFor } from '../logic/study.js';
import { mountQuiz } from '../ui/quiz.js';
import { wireSay } from '../ui/media.js';
import { complete } from '../ui/complete.js';
import { esc } from '../ui/dom.js';

const sayAll = q => (q.type === 'ox' ? `${q.q} 맞으면 오, 틀리면 엑스를 눌러요.` : `${q.q} ${q.options.map((o, i) => `${i + 1}번, ${o}`).join('. ')}`);

export async function render(el, ctx) {
  const date = ctx.params.date, subj = ctx.params.s, kid = ctx.kid, wrap = document.createElement('div');
  const title = subj ? `${subj} 문제` : '교과 문제';
  wrap.innerHTML = `<header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">${esc(title)}</h1><span></span></header><div class="page"><p>문제를 가져오고 있어요…</p></div>`;
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go('#/');
  const page = wrap.querySelector('.page');
  const file = await loadProblems(date);
  if (!wrap.isConnected) return;
  if (file === undefined) return void (page.innerHTML = '<p>문제를 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  const items = studyFor(file, kid.level, date)?.filter(q => !subj || q.subject === subj);
  if (!items?.length) return void (page.innerHTML = `<p>이날은 ${esc(title)}가 없어요.</p>`);

  page.innerHTML = `<section class="sheet quiz"><h2>오늘의 ${esc(title)}</h2></section><p class="fb" id="msg" aria-live="polite"></p><button type="button" class="primary" id="back" hidden>홈으로</button>`;
  const box = page.querySelector('.quiz');
  mountQuiz(box, items, {
    onWrong: (q, i, qi) => {
      qi.querySelector(`[data-v="${q.type === 'ox' ? (q.answer ? 1 : 0) : q.answer}"]`)?.classList.add('right');
      const hint = qi.querySelector('.hint-box');
      hint.hidden = false;
      hint.innerHTML = `<span>풀이: ${esc(q.explain)}</span>`;
    },
    onGraded: async ({ correct, total, wrong }) => {
      const ok = await complete(ctx, date, subj ? `study:${subj}` : 'study', { correct, total, wrong: wrong.map(i => items[i]) });
      page.querySelector('#msg').textContent = !ok ? '저장하지 못했어요. 부모님께 알려 주세요.'
        : correct === total ? '다 맞혔어요!' : '잘했어요! 틀린 문제는 풀이를 읽어 봐요. 토요일 복습에 다시 나와요.';
      page.querySelector('#back').hidden = false;
    },
  });
  items.forEach((q, i) => {
    const qi = box.querySelector(`[data-q="${i}"]`);
    qi.querySelector('p').insertAdjacentHTML('afterbegin', `<span class="subj">${esc(q.subject)}</span> `);
    if (kid.level === 'grade1') qi.querySelector('[data-say]').dataset.say = sayAll(q);   // 1학년은 보기까지 읽어 준다
  });
  page.querySelector('#back').onclick = () => ctx.go('#/');
  wireSay(wrap);
}
