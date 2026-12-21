// 학습지 수학 문제 한 칸(그림 학습지 스펙 5.2, 시안 C 왼쪽): 왼쪽 동전 자리판, 오른쪽 식과 숫자판.
// mode: solve(item.show대로) · hint(동전을 다 보여 줌) · reveal(답 칸에 흐린 정답)
import { coinBoard, coinable } from './coins.js';
import { esc } from './dom.js';

const PLACE_COLOR = ['#2E9E48', '#2F6FDB', '#F08A24'];   // 일·십·백
const OP = { '+': '+', '-': '−', '×': '×' };
const josa = n => ([0, 1, 3, 6, 7, 8].includes(n % 10) ? ['은', '과'] : ['는', '와']);   // 일·삼·육·칠·팔·십·영은 받침이 있다

const colored = n => String(n).split('').map((d, k, a) => `<span style="color:${PLACE_COLOR[a.length - 1 - k] ?? 'inherit'}">${d}</span>`).join('');

export const mathRowText = (it, v) => {
  if (it.op === '÷') return `${it.a}÷${it.b}=${v?.q ?? ''}${it.answer.r || v?.r ? ` 나머지 ${v?.r ?? ''}` : ''}`;
  if (it.op === 'split') return `${it.a}${josa(it.a)[0]} ${it.b}${josa(it.b)[1]} ${v ?? ''}`;
  if (it.op === 'make10') return `${it.a}+${v ?? ''}=10`;
  return `${it.a}${OP[it.op]}${it.b}=${v ?? ''}`;
};

// 답 칸: 세로셈은 답의 자릿수, 가로식은 두 칸 이상, 나눗셈은 몫·나머지 자릿수(나머지 칸은 나머지가 있을 때만)
export const answerFields = it => (it.op === '÷'
  ? [{ len: String(it.answer.q).length, ans: it.answer.q }, ...(it.answer.r ? [{ len: String(it.answer.r).length, ans: it.answer.r }] : [])]
  : [{ len: it.layout === 'vertical' ? String(it.answer).length : Math.max(2, String(it.answer).length), ans: it.answer, rtl: it.layout === 'vertical' }]
).map(f => ({ ...f, value: '' }));

export const hintNote = (it, mode) => (mode === 'hint' ? (coinable(it) ? '동전을 보고 다시 해 봐요' : '식을 천천히 다시 살펴봐요')
  : mode === 'reveal' ? '흐린 숫자를 따라 넣어 봐요' : '');

export function renderMathItem(box, it, { mode, given, answer }) {
  const vertical = it.layout === 'vertical';
  const fields = answerFields(it);
  let active = 0;
  const show = mode === 'solve' ? it.show : coinable(it) ? 'full' : 'none';
  const note = hintNote(it, mode);

  const slots = (f, idx) => {
    const g = mode === 'reveal' ? (f.rtl ? String(f.ans).padStart(f.len) : String(f.ans).padEnd(f.len)) : '';
    const cells = Array.from({ length: f.len }, (_, j) => {
      const typed = f.rtl ? f.value[f.len - 1 - j] : f.value[j];
      return typed != null ? `<span>${typed}</span>` : `<span class="ghost">${(g[j] ?? '').trim()}</span>`;
    });
    return `<button type="button" class="slots ${idx === active ? 'on' : ''}" data-f="${idx}" aria-label="답 칸">${cells.join('')}</button>`;
  };
  const expr = () => {
    if (vertical) return `<div class="vert"><div class="vrow">${colored(it.a)}</div>
      <div class="vrow"><span class="op">${OP[it.op]}</span>${colored(it.b)}</div><div class="vline"></div><div class="vrow">${slots(fields[0], 0)}</div></div>`;
    if (it.op === '÷') return `<div class="big">${it.a} ÷ ${it.b} = ${slots(fields[0], 0)}${fields[1] ? ` <span class="small">나머지</span> ${slots(fields[1], 1)}` : ''}</div>`;
    if (it.op === 'split') return `<div class="big">${it.a}<span class="small">${josa(it.a)[0]}</span> ${it.b}<span class="small">${josa(it.b)[1]}</span> ${slots(fields[0], 0)}</div>`;
    if (it.op === 'make10') return `<div class="big">${it.a} + ${slots(fields[0], 0)} = 10</div>`;
    return `<div class="big">${it.a} ${OP[it.op]} ${it.b} = ${slots(fields[0], 0)}</div>`;
  };
  const draw = () => {
    box.innerHTML = `<div class="math-item ${show === 'none' ? 'solo' : ''}">
      ${show === 'none' ? '' : `<div class="coins-side">${coinBoard(it, show)}</div>`}
      <div class="calc-side">${note ? `<p class="ws-note">${note}</p>` : ''}${mode !== 'solve' && given != null ? `<p class="small">내가 쓴 답: ${esc(mathRowText(it, given))}</p>` : ''}
        <div class="expr">${expr()}</div>
        <div class="numpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
          <button type="button" data-k="del" aria-label="지우기">지우기</button><button type="button" data-k="0">0</button><button type="button" data-k="ok" class="ok">확인</button></div></div></div>`;
    box.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { active = +b.dataset.f; draw(); }; });
    box.querySelector('.numpad').onclick = e => {
      const k = e.target.closest('[data-k]')?.dataset.k, f = fields[active];
      if (!k) return;
      if (k === 'ok') {
        const empty = fields.findIndex(x => x.value === '');
        if (empty >= 0) { active = empty; return draw(); }   // 빈 칸으로 데려간다
        const val = x => (x.rtl ? [...x.value].reverse().join('') : x.value);
        return answer(it.op === '÷' ? { q: val(fields[0]), r: fields[1] ? val(fields[1]) : '' } : val(fields[0]));
      }
      if (k === 'del') f.value = f.value.slice(0, -1);
      else if (f.value.length < f.len) { f.value += k; if (f.value.length === f.len && active < fields.length - 1) active++; }
      draw();
    };
  };
  draw();
}
