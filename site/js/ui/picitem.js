// 그림 교과 문제 한 칸(그림 학습지 스펙 5.1·8.5, 시안 subject-items): 보기 사진, 사진 두 장 비교, 사진과 빈칸 낱말 카드.
// 학습지 틀(ui/sheet.js)의 render로 쓴다. 토요일 복습의 신문 퀴즈(ox·choice·pick)도 같은 칸으로 그린다.
import { esc, photoHtml } from './dom.js';
import { sayBtn } from './quiz.js';
import { wireSay } from './media.js';

const key = (q, v) => (q.type === 'ox' ? (v ? '1' : '0') : String(v));
const sayAll = q => { const q1 = q.fill ? `${q.q} ${q.fill.replace('___', '빈칸')}` : q.q; return q.type === 'ox' ? `${q1} 맞으면 오, 틀리면 엑스를 눌러요.` : `${q1} ${q.options.map((o, i) => `${i + 1}번, ${o}`).join('. ')}`; };

export const picIsRight = (q, v) => v === q.answer;
export const picRowText = (q, v) => `${q.q.length > 16 ? `${q.q.slice(0, 16)}…` : q.q} → ${q.type === 'ox' ? (v ? 'O' : 'X') : q.options?.[v]}`;

export function picItemHtml(q, { mode = 'solve', given = null, readAll = false } = {}) {
  const g = given == null ? null : key(q, given), right = key(q, q.answer);
  // 버튼 공통: hint는 고른 것만 흐리게·못 누르게, reveal은 정답에 빨간 동그라미·나머지는 못 누르게
  const btn = (v, cls, inner, label = '') => {
    const off = (mode === 'hint' && v === g) || (mode === 'reveal' && v !== right);
    const c = [cls, mode === 'hint' && v === g ? 'dim' : '', mode === 'reveal' && v === right ? 'right' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${c}" data-v="${v}" aria-pressed="${mode === 'solve' && v === g}"${label}${off ? ' disabled' : ''}>${inner}</button>`;
  };
  const opts = q.options ?? [];
  let body;
  if (q.optionImages?.length) {
    body = `<div class="pic-opts n${opts.length}">${opts.map((o, j) => btn(String(j), 'pic-opt',
      `<img src="${esc(q.optionImages[j].src)}" alt="${esc(o)}"><b>${esc(o)}</b><small>사진: ${esc(q.optionImages[j].credit)}</small>`)).join('')}</div>`;
  } else if (q.fill) {
    const [before, after] = q.fill.split('___');
    const word = mode === 'solve' && given != null ? esc(opts[given]) : '';
    body = `<div class="pic-fill">${q.image ? `<figure class="pic-big">${photoHtml(q.image)}</figure>` : ''}
      <div><p class="fill-line">${esc(before)}<span class="blank${word ? ' filled' : ''}">${word}</span>${esc(after)}</p>
      <div class="pic-cards">${opts.map((o, j) => btn(String(j), 'pic-card', esc(o))).join('')}</div></div></div>`;
  } else {
    const pic = q.image ? `<figure class="pic-big">${photoHtml(q.image)}</figure>` : '';
    const things = q.things ? `<div class="things" aria-label="${q.things.n}개">${`<span>${esc(q.things.emoji)}</span>`.repeat(q.things.n)}</div>` : '';
    const buttons = q.type === 'ox'
      ? btn('1', 'ox j', 'O', ' aria-label="O"') + btn('0', 'ox j', 'X', ' aria-label="X"')
      : opts.map((o, j) => btn(String(j), q.type === 'pick' ? 'emoji-btn' : 'opt', esc(o))).join('');
    body = `${pic}${things}<div class="opts pic-plain">${buttons}</div>`;
  }
  const note = mode === 'hint' ? '<p class="pic-note">다시 골라 봐요</p>'
    : mode === 'reveal' ? `<p class="pic-note">정답을 눌러 봐요</p><div class="hint-box">${q.evidence ? `<span>근거 문장: <mark>${esc(q.evidence)}</mark></span>` : `<span>풀이: ${esc(q.explain)}</span>`}</div>` : '';
  return `<div class="pic-item"><p class="pic-q">${sayBtn(readAll ? sayAll(q) : q.q)} ${esc(q.q)}</p>${note}${body}</div>`;
}

export function renderPicItem(box, q, { answer, ...o }) {
  box.innerHTML = picItemHtml(q, o);
  box.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => answer(q.type === 'ox' ? b.dataset.v === '1' : Number(b.dataset.v)); });
  wireSay(box);
}
