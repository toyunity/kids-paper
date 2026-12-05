// 퀴즈 묶음(ox·choice·pick): 고르기 → 채점하기 → 맞으면 빨간 동그라미. 틀린 문제는 onWrong이 알려 준다.
import { gradeQuiz } from '../logic/paper.js';
import { esc } from './dom.js';

const CIRCLE = '<svg class="circle" width="56" height="50" viewBox="0 0 56 50" role="img" aria-label="맞았어요"><path d="M30 5 C12 3 4 16 6 28 C8 42 26 47 40 41 C52 35 53 18 44 10 C38 5 30 4 24 6" fill="none" stroke="#D93A2B" stroke-width="3.5" stroke-linecap="round"/></svg>';
export const sayBtn = t => `<button type="button" class="say" data-say="${esc(t)}" aria-label="읽어주기" hidden>🔊</button>`;

const itemHtml = (q, i) => `
  <div class="qi q-${q.type}" data-q="${i}">
    <div class="qn"><span class="j">${i + 1}</span></div>
    <p>${esc(q.q)} ${sayBtn(q.q)}</p>
    <div class="opts">${q.type === 'ox'
      ? '<button type="button" class="ox j" data-v="1" aria-pressed="false" aria-label="O">O</button><button type="button" class="ox j" data-v="0" aria-pressed="false" aria-label="X">X</button>'
      : q.options.map((o, j) => `<button type="button" class="${q.type === 'pick' ? 'emoji-btn' : 'opt'}" data-v="${j}" aria-pressed="false">${esc(o)}</button>`).join('')}</div>
    <div class="hint-box" hidden></div>
  </div>`;

export function mountQuiz(el, quiz, { onWrong, onGraded } = {}) {
  el.insertAdjacentHTML('beforeend', quiz.map(itemHtml).join('') + '<button type="button" class="primary" data-grade disabled>채점하기</button><p class="fb" data-score aria-live="polite"></p>');
  const answers = quiz.map(() => null), grade = el.querySelector('[data-grade]');
  let result = null;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-q] [data-v]'); if (!b || result) return;
    const qi = b.closest('[data-q]'), i = Number(qi.dataset.q);
    qi.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    answers[i] = quiz[i].type === 'ox' ? b.dataset.v === '1' : Number(b.dataset.v);
    grade.disabled = answers.some(a => a == null);
  });
  grade.onclick = () => {
    result = gradeQuiz(quiz, answers);
    el.querySelectorAll('[data-q] [data-v]').forEach(b => { b.disabled = true; });
    quiz.forEach((q, i) => {
      const qi = el.querySelector(`[data-q="${i}"]`);
      if (!result.wrong.includes(i)) return qi.querySelector('.qn').insertAdjacentHTML('beforeend', CIRCLE);
      qi.querySelector('[aria-pressed="true"]')?.classList.add('wrong');
      onWrong?.(q, i, qi);
    });
    grade.hidden = true;
    el.querySelector('[data-score]').textContent = `${result.total}문제 중 ${result.correct}개 맞혔어요!`;
    onGraded?.(result, answers);
  };
  return { get result() { return result; }, answers };
}
