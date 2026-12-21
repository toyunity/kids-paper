// 공통 학습지 틀(그림 학습지 스펙 5.1, 시안 C): 한 문제씩 풀기 → 한 장 채점 → 틀린 것만 고쳐서 100점 도장.
// 문제 한 칸은 opts.render가 그린다(수학 학습지·교과 문제가 같은 틀을 쓴다).
// 돌려주는 Promise는 100 도장이 찍히는 순간 처음 푼 결과로 풀린다(그때 저장한다). 도장 뒤 [다음 ▶]은 opts.onNext, [홈으로]는 onExit.
// 풀거나 고치는 도중 [홈으로]로 나가면 풀리지 않는다(그 장은 저장하지 않음).
import { gradeSheet, fixMode, stripState } from '../logic/sheet.js';
import { esc } from './dom.js';

const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function mountSheet(el, { items, head = '', render, isRight, rowText, onExit, onNext }) {
  return new Promise(resolve => {
    const root = document.createElement('div');   // 화면을 떠났는지는 이 칸이 붙어 있는지로 본다(el은 늘 붙어 있는 #app)
    el.replaceChildren(root);
    const answers = items.map(() => null), start = Date.now();
    let cur = 0, tick = null;
    const top = right => `<header class="ws-top"><button type="button" id="ws-home">홈으로</button>${right}<span class="ws-head">${head}</span></header>`;
    const home = () => { clearInterval(tick); onExit?.(); };

    const solve = i => {
      cur = i;
      const strip = stripState(items.length, answers, cur).map((s, k) => `<button type="button" class="${s}" data-go="${k}" aria-label="${k + 1}번">${k + 1}</button>`).join('');
      root.innerHTML = `${top(`<nav class="ws-strip">${strip}</nav>`)}<span class="ws-clock small">⏱ ${clock(Date.now() - start)}</span><div class="ws-box"></div>`;
      root.querySelector('#ws-home').onclick = home;
      root.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => solve(Number(b.dataset.go)); });
      render(root.querySelector('.ws-box'), items[i], { mode: 'solve', given: answers[i], answer: v => {
        answers[i] = v;
        const empty = answers.findIndex(a => a == null);
        if (empty < 0) grade(); else solve(i + 1 < items.length && answers[i + 1] == null ? i + 1 : empty);
      } });
    };
    tick = setInterval(() => {
      if (!root.isConnected) return clearInterval(tick);   // 뒤로 가기·스와이프로 떠난 경우
      const c = root.querySelector('.ws-clock'); if (c) c.textContent = `⏱ ${clock(Date.now() - start)}`;
    }, 1000);

    const grade = () => {
      clearInterval(tick);
      const ms = Date.now() - start, first = gradeSheet(items, answers, isRight);
      const ok = [...first.marks], misses = first.marks.map(m => (m ? 0 : 1));
      const result = { correct: first.correct, total: first.total, wrong: first.wrong, ms };
      const show = () => {
        const done = ok.every(Boolean);
        root.innerHTML = `${top('<h1>한 장 다 풀었어요!</h1>')}
          <p class="small ws-sum">걸린 시간 ${clock(ms)} · ${first.total}문제 중 ${first.correct}개 맞혔어요</p>
          <ol class="ws-grade">${items.map((it, i) => `<li class="${ok[i] ? 'o' : 'x'}"><i>${i + 1}</i><b>${ok[i] ? '○' : '✕'}</b> ${esc(rowText(it, answers[i]))}${ok[i] ? '' : ` <button type="button" data-fix="${i}">고치기</button>`}</li>`).join('')}</ol>
          ${done ? '<div class="ws-done"><div class="stamp100" aria-label="100점">100</div><button type="button" class="primary" id="ws-next">다음 ▶</button></div>' : ''}`;
        root.querySelector('#ws-home').onclick = home;
        root.querySelectorAll('[data-fix]').forEach(b => { b.onclick = () => fix(Number(b.dataset.fix)); });
        if (done) { resolve(result); root.querySelector('#ws-next').onclick = () => onNext?.(); }   // 두 번 풀려도 처음 한 번만
      };
      const fix = i => {
        root.innerHTML = `${top(`<h1>${i + 1}번 고치기</h1>`)}<div class="ws-box"></div>`;
        root.querySelector('#ws-home').onclick = home;
        render(root.querySelector('.ws-box'), items[i], { mode: fixMode(misses[i]), given: answers[i], answer: v => {
          answers[i] = v;
          if (isRight(items[i], v)) { ok[i] = true; show(); } else { misses[i]++; fix(i); }
        } });
      };
      show();
    };
    solve(0);
  });
}
