// 수업 문제 칸(스펙 6.2, 6.3): 수 쓰기(num), 고르기(choice·ox), 서술형(word) 네 단계와 풀이 쓰기.
// mountItem은 문제 하나를 그리고, 아이가 [다음]을 누르면 Result로 풀린다. document는 함수 안에서만 쓴다(node에서 import 가능).
import { figHtml, columnSteps } from './figs.js';
import { renderActivity } from './activities.js';
import { esc } from './dom.js';

const OPS = ['+', '-', '×', '÷'];
const OP_NAME = { '+': '더하기', '-': '빼기', '×': '곱하기', '÷': '나누기' };
const opText = op => (op === '-' ? '−' : op);
const NO = '①②③④⑤⑥';
const PLACE = { ones: '일의 자리', tens: '십의 자리', hundreds: '백의 자리' };
const STAGE = ['묻는 것', '아는 것', '식', '답'];
const CHECKS = ['묻는 것을 썼나요?', '식을 썼나요?', '계산이 맞나요?', '단위를 붙였나요?'];
const PAD = `<div class="numpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
  <button type="button" data-k="del" aria-label="지우기">지우기</button><button type="button" data-k="0">0</button><button type="button" data-k="ok" class="ok">확인</button></div>`;

const shuffle = (xs, rng) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 받침에 맞는 '이에요/예요': 한글은 끝 글자 받침, 숫자·글자는 읽는 소리(2 이, 4 사, 5 오, 9 구, O 오)
const ieyo = v => { const c = String(v).at(-1), h = c.charCodeAt(0) - 0xAC00; return (h >= 0 && h < 11172 ? h % 28 === 0 : '2459O'.includes(c)) ? '예요' : '이에요'; };

export const parseFrame = frame => frame.split(/\{(\d+)\}/).map((s, i) => (i % 2 ? { blank: Number(s) } : { text: s })).filter(p => p.text !== '');

// ② 아는 수: 빼기·나누기는 누른 차례가 known과 같아야 하고(큰 수 먼저), 더하기·곱하기는 차례 상관없다
export const knownOk = (picks, known, op) => {
  const key = xs => (op === '-' || op === '÷' ? xs : [...xs].sort((x, y) => x - y)).join();
  return picks.length === known.length && key(picks) === key(known);
};

// ③ 식에 보여 줄 두 수: 어림(round) 서술형은 몇백으로 어림한 check의 수, 아니면 문장 속 아는 수
export const shownOperands = item => (item.round ? item.check.split(' ').filter((_, i) => i !== 1).map(Number) : item.known);

export const wordOptions = (item, rng) => ({ asks: shuffle([item.ask, ...item.decoys], rng), ops: [...OPS], units: shuffle([item.unit, ...item.unitDecoys], rng) });

// 답 칸: rtl이면 오른쪽(일의 자리)부터 채운다(세로셈). faded면 빈 칸에 흐린 답을 보여 준다(보이기만, 채점은 쓴 것만).
const field = (want, rtl, faded = false) => ({ want: String(want), len: String(want).length, rtl, faded, value: '', lock: false });
const read = f => (f.rtl ? [...f.value].reverse().join('') : f.value);
const slot = (s, f, k) => `<button type="button" class="slots${k === s.active && !f.lock ? ' on' : ''}" data-f="${k}" aria-label="답 칸">${Array.from({ length: f.len }, (_, j) => {
  const c = f.rtl ? f.value[f.len - 1 - j] : f.value[j];
  return c ? `<span>${c}</span>` : `<span class="faded">${f.faded ? f.want[j] : ''}</span>`;
}).join('')}</button>`;
const chips = (name, list, sel) => `<span class="chips">${list.map((x, i) => `<button type="button" data-${name}="${i}" aria-pressed="${sel === i}">${esc(opText(x))}</button>`).join('')}</span>`;

export function mountItem(el, item, { mode = 'practice', faded = [], wordMode = 'frame', input = 'pen', index = 0, onLearn } = {}) {
  return new Promise(resolve => {
    el.innerHTML = `<div class="drill item">
      <div class="sheet"><div data-body></div><div data-extra></div>
        <p class="note" data-ex hidden></p>
        <div class="row inav"><button type="button" data-hint hidden>💡 힌트</button>${onLearn && mode !== 'check' ? '<button type="button" data-learn>그림 다시 보기</button>' : ''}<p class="fb" data-fb aria-live="polite" hidden></p><button type="button" class="primary" data-next hidden>다음 ▶</button></div>
      </div>${PAD}</div>`;
    const root = el.firstElementChild, $ = q => root.querySelector(q);
    const s = { fields: [], active: 0 };
    let result = null;
    const api = {
      s, check: mode === 'check', extra: $('[data-extra]'),
      say(t = '', cls = '', note = '') { Object.assign($('[data-fb]'), { textContent: t, className: `fb ${cls}`, hidden: !t }); Object.assign($('[data-ex]'), { textContent: note, hidden: !note }); },
      nextField() { const k = s.fields.findIndex(f => !f.lock); s.active = k < 0 ? s.fields.length : k; return k >= 0; },
      finish(r) { result = r; s.fields.forEach(f => { f.lock = true; }); $('[data-next]').hidden = false; draw(); },
      draw: () => draw(),
    };
    const ui = (item.type === 'num' ? numUi : item.type === 'word' ? wordUi : pickUi)(item, { mode, faded, wordMode, input, index }, api);
    function draw() {
      $('[data-body]').innerHTML = ui.html();
      $('.numpad').hidden = !ui.pad();
      $('[data-hint]').hidden = !!result || !ui.hint?.();
    }
    const key = k => {
      if (k === 'ok') return ui.ok?.();
      const f = s.fields[s.active];
      if (!f || f.lock) return;
      if (k === 'del') f.value = f.value.slice(0, -1);
      else if (f.value.length < f.len) f.value += k;
      draw();
    };
    root.onclick = e => {
      const d = e.target.closest('button')?.dataset;
      if (!d) return;
      if ('next' in d) return result && resolve(result);
      if ('learn' in d) return onLearn();
      if (result) return;
      if (d.k) return key(d.k);
      if (d.f != null) { if (!s.fields[+d.f].lock) { s.active = +d.f; draw(); } return; }
      ui.click?.(d);
    };
    draw();
  });
}

// ── 수 쓰기: 세로셈(오른쪽부터) 또는 가로(왼쪽부터). 같이 풀기의 steps는 단계마다 그 자리 칸 하나만 연다 ──
function numUi(item, { mode, faded }, api) {
  const { s } = api, vertical = item.layout === 'vertical', steps = mode === 'worked' && item.steps?.length ? item.steps : null;
  s.fields = steps ? steps.map((st, k) => field(st.value, true, faded[k])) : [field(item.answer, vertical, faded.some(Boolean))];
  const first = [], open = steps ? steps.map((_, k) => !!faded[k]) : [];   // 단계 설명: 흐린 답이면 처음부터, 아니면 [힌트]나 틀렸을 때
  const [a, op, b] = item.check.split(' '), cols = Math.max(a.length, b.length);
  const places = steps && (op === '+' || op === '-') ? columnSteps(+a, +b, op).places : [];
  // 자리 p를 채우는 칸(단계). 답 칸이 없는 자리(130 − 49 = 81의 백)는 마지막 단계가 맡는다
  const fieldAt = p => { let end = 0; const k = s.fields.findIndex(f => (end += f.len) > p); return k < 0 ? s.fields.length - 1 : k; };
  const changed = p => op === '-' && places[p] && places[p].topAfter !== places[p].top && fieldAt(p) <= s.active;
  // 위에 작게 쓰는 수: 받아올린 1은 아랫자리 단계를 맞힌 뒤, 받아내린 뒤 윗수는 그 자리 단계부터(맨 앞 0은 안 쓴다)
  const mark = p => (op === '+' ? (places[p]?.carryIn && fieldAt(p - 1) < s.active ? 1 : '')
    : changed(p) && (places[p].topAfter || p < a.length - 1) ? places[p].topAfter : '');
  const digits = (n, top) => [...n].map((d, j) => { const p = n.length - 1 - j, cls = [steps && fieldAt(p) === s.active && 'now', top && changed(p) && 'x'].filter(Boolean).join(' '); return `<span class="${cls}">${d}</span>`; }).join('');
  const vert = () => `<div class="vert">
    ${steps ? `<div class="vrow marks">${Array.from({ length: cols }, (_, j) => `<span>${mark(cols - 1 - j)}</span>`).join('')}</div>` : ''}
    <div class="vrow">${digits(a, true)}</div><div class="vrow"><span class="op">${opText(op)}</span>${digits(b)}</div>
    <div class="vline"></div><div class="vrow">${s.fields.map((f, k) => slot(s, f, k)).reverse().join('')}</div></div>`;
  const stepBox = k => `<div class="stepbox"><span class="tag">${NO[k]} ${PLACE[steps[k].frame]} · 단계 ${k + 1} / ${steps.length}</span>${open[k] ? `<p class="say">${esc(steps[k].say)}</p>` : ''}</div>`;
  return {
    html: () => `${item.fig ? figHtml(item.fig, (item.fig.frames?.length ?? 1) - 1) : ''}${item.q ? `<p class="prompt">${esc(item.q)}</p>` : ''}
      ${vertical ? vert() : `<div class="big">${item.q ? '' : `${esc(item.check.replace(/-/g, '−'))} =`} ${slot(s, s.fields[0], 0)}</div>`}
      ${steps && s.active < steps.length ? stepBox(s.active) : ''}`,
    pad: () => true,
    hint: () => steps && s.active < steps.length && !open[s.active],
    click(d) { if ('hint' in d && steps) { open[s.active] = true; api.draw(); } },
    ok() {
      const k = s.active, f = s.fields[k];
      if (!f?.value) return;
      const got = read(f), right = got === f.want;
      first[k] ??= got;
      if (steps && !right) { f.value = ''; open[k] = true; api.say('다시 해 봐요.', 'no'); return api.draw(); }   // 단계 칸은 맞을 때까지
      f.lock = true;
      if (api.nextField()) { api.say('맞았어요!', 'ok'); return api.draw(); }
      const correct = first.every((g, j) => g === s.fields[j].want);
      if (steps) api.say('다 풀었어요!', 'ok');
      else if (!api.check) api.say(correct ? '맞았어요!' : `정답은 ${item.answer}${ieyo(item.answer)}.`, correct ? 'ok' : 'no', correct ? '' : item.explain);
      api.finish({ correct, given: Number([...first].reverse().join('')), frameOk: null, media: [] });
    },
  };
}

// ── 고르기(choice)·OX: 한 번 고른다. 틀리면 정답과 풀이를 보여 준다 ──
function pickUi(item, _, api) {
  const ox = item.type === 'ox', labels = ox ? ['O', 'X'] : item.options, right = ox ? (item.answer ? 0 : 1) : item.answer;
  let picked = null;
  return {
    html: () => `<p class="prompt">${esc(item.q)}</p><div class="choices opts">${labels.map((o, i) => {
      const cls = picked == null || picked === right ? '' : i === right ? 'right' : i === picked ? 'wrong' : '';
      return `<button type="button" class="${cls}" data-c="${i}" aria-pressed="${picked === i}"${picked == null ? '' : ' disabled'}>${esc(o)}</button>`;
    }).join('')}</div>`,
    pad: () => false,
    click(d) {
      if (d.c == null || picked != null) return;
      picked = +d.c;
      const correct = picked === right;
      api.say(correct ? '맞았어요!' : `정답은 ${labels[right]}${ieyo(labels[right])}.`, correct ? 'ok' : 'no', correct ? '' : item.explain);
      api.finish({ correct, given: ox ? picked === 0 : picked, frameOk: null, media: [] });
    },
  };
}

// ── 서술형: ① 묻는 것 ② 아는 것 ③ 식 ④ 답, 그다음 ⑤ 풀이 쓰기(빈칸 또는 직접 쓰기) ──
function wordUi(item, { faded, wordMode, input, index }, api) {
  const { s } = api, o = wordOptions(item, Math.random), fade = faded.some(Boolean), [a, b] = item.known, parts = parseFrame(item.frame);
  const given = {}, tried = [], blanksOk = [];
  let stage = 0, firstOk = true, picks = [], sel = null, write = null;
  const finish = (media = []) => api.finish({ correct: firstOk, given, frameOk: wordMode === 'write' || fade ? null : blanksOk.every(Boolean), media });
  const advance = () => {
    stage++; sel = null; picks = [];
    if (stage === 3) { s.fields = [field(item.answer, false, fade)]; s.active = 0; }
    if (stage === 4) { s.fields = wordMode === 'write' ? [] : parts.filter(p => 'blank' in p).map(p => field(p.blank, false, fade)); s.active = 0; }
    if (stage === 4 && wordMode === 'write') startWrite();
    api.draw();
  };
  // 단계 채점: 맞으면 다음 단계. 틀리면 같이·혼자 풀기는 힌트를 보여 주고 다시, 확인은 정답을 보여 주고 다음 단계로
  const judge = (right, hint, answer) => {
    if (!tried[stage]) { tried[stage] = true; firstOk &&= right; }
    if (right) { api.say('맞았어요!', 'ok'); return advance(); }
    if (api.check) { api.say(`정답은 ${answer}${ieyo(answer)}.`, 'no'); return advance(); }
    api.say('다시 해 봐요.', 'no', hint);
    api.draw();
  };
  // 문장 속 수는 자리(i)로 누른다: 같은 수가 두 번 나와도([5, 5]) 둘 다 고를 수 있게
  const textHtml = () => {
    let i = 0;
    const num = (x, k) => `<button type="button" class="num" data-n="${x}" data-i="${k}" aria-pressed="${stage > 1 ? item.known.includes(+x) : picks.some(p => p.i === k)}">${x}</button>`;
    const tok = t => t.split(/(\d+)/).map((x, j) => (j % 2 ? num(x, i++) : esc(x))).join('');
    const at = stage > 0 ? item.text.indexOf(item.ask) : -1;
    return at < 0 ? tok(item.text) : `${tok(item.text.slice(0, at))}<span class="asked">${tok(item.ask)}</span>${tok(item.text.slice(at + item.ask.length))}`;
  };
  // 어림 서술형: ② 아는 수를 누른 뒤 ③ 식부터는 어림한 수로 보여 주고, 답에는 '약'을 붙인다(④ 답 = check)
  const [x, y] = shownOperands(item), about = item.round ? '약 ' : '';
  const done = [esc(item.ask), `${a}, ${b}${item.round ? ` → 어림하면 ${x}, ${y}` : ''}`, `${x} ${opText(item.op)} ${y}`, `${about}${item.answer}${esc(item.unit)}`];
  const now = [() => chips('ask', o.asks, sel), () => `${picks.map(p => p.n).join(', ')} <span class="small">(문장 속 수를 눌러요)</span>`,
    () => `${x} ${chips('op', o.ops, sel)} ${y}`, () => `${about}${slot(s, s.fields[0], 0)} ${chips('unit', o.units, sel)}`];
  const frameHtml = () => { let j = -1; return parts.map(p => ('blank' in p ? slot(s, s.fields[++j], j) : esc(p.text))).join(''); };
  const startWrite = () => {
    api.extra.innerHTML = '<p class="small">⑤ 풀이 쓰기: 묻는 것, 식, 답과 단위를 넣어 써요.</p><div data-w></div><button type="button" class="primary" data-done>다 썼어요</button>';
    write = renderActivity(api.extra.querySelector('[data-w]'), { type: 'write', prompt: '풀이를 써 보세요' }, index, { input, task: 'lesson' });
  };
  const finishWrite = async () => {
    if (!write.filled()) return api.say('풀이를 먼저 써 봐요.');
    const btn = api.extra.querySelector('[data-done]');
    btn.hidden = true;   // collect를 두 번 부르지 않게
    let r;
    try { r = await write.collect(n => n); } catch { btn.hidden = false; return api.say('다시 눌러 주세요.', 'no'); }   // 그림 저장이 실패해도 멈추지 않게
    given.write = r.answer;   // 펜·말은 미디어 이름, 글자는 쓴 글
    api.extra.insertAdjacentHTML('beforeend', `<div class="note"><b>이렇게 쓸 수 있어요</b><p>${esc(item.model)}</p></div>
      <div>${CHECKS.map(c => `<label class="chk"><input type="checkbox"> ${c}</label>`).join('')}</div>`);
    finish(r.media);
  };
  return {
    html: () => `<p class="wordq${stage === 1 ? ' tap' : ''}">${textHtml()}</p>
      <div class="four">${STAGE.map((t, k) => `<div class="st ${k < stage ? 'ok' : k === stage ? 'now' : 'wait'}"><span class="n">${NO[k]}</span><span>${t}${k < stage ? `: ${done[k]}` : k === stage ? `: ${now[k]()}` : ''}</span></div>`).join('')}</div>
      ${stage >= 4 && wordMode !== 'write' ? `<div><p class="small">⑤ 풀이 쓰기: 빈칸을 채워 풀이를 완성해요.</p><div class="frame">${frameHtml()}</div></div>` : ''}`,
    pad: () => !(stage >= 4 && wordMode === 'write'),
    click(d) {
      if (stage === 0 && d.ask != null) {
        sel = +d.ask; given.ask ??= o.asks[sel];
        const right = o.asks[sel] === item.ask; if (!right) sel = null;
        return judge(right, '문제의 마지막 문장에서 무엇을 묻는지 찾아요.', item.ask);
      }
      if (stage === 1 && d.n != null) {   // 같은 자리를 다시 누르면 뺀다
        const i = +d.i;
        picks = picks.some(p => p.i === i) ? picks.filter(p => p.i !== i) : [...picks, { i, n: +d.n }];
        if (picks.length < item.known.length) return api.draw();
        const ns = picks.map(p => p.n);
        given.known ??= ns;
        picks = [];
        return judge(knownOk(ns, item.known, item.op), `문장 속 수 두 개를 눌러요.${{ '-': ' 빼기는 큰 수를 먼저 눌러요.', '÷': ' 나누기는 나누어지는 수를 먼저 눌러요.' }[item.op] ?? ''}`, `${a}, ${b}`);
      }
      if (stage === 2 && d.op != null) {
        sel = +d.op; given.op ??= o.ops[sel];
        const right = o.ops[sel] === item.op; if (!right) sel = null;
        return judge(right, item.explain.split(/(?<=[.!?])\s/)[0], OP_NAME[item.op]);
      }
      if (stage === 3 && d.unit != null) { sel = +d.unit; return api.draw(); }
      if (stage === 4 && 'done' in d && write) return finishWrite();
    },
    ok() {
      if (stage === 3) {
        const f = s.fields[0];
        if (!f.value || sel == null) return api.say('수를 쓰고 단위도 골라요.');
        const n = Number(f.value), u = o.units[sel], okN = n === item.answer, okU = u === item.unit;
        given.answer ??= n; given.unit ??= u;
        if (!api.check) { if (!okN) f.value = ''; if (!okU) sel = null; }
        return judge(okN && okU, [!okN && (item.round ? `몇백으로 어림한 수로 계산해요: ${item.check.replace('-', '−')}` : '식을 일의 자리부터 다시 계산해 봐요.'), !okU && '단위는 묻는 말 속에 있어요.'].filter(Boolean).join(' '), `${about}${item.answer}${item.unit}`);
      }
      const f = stage === 4 && s.fields[s.active];
      if (!f?.value || f.lock) return;
      const right = f.value === f.want;
      blanksOk[s.active] ??= right;
      if (!right && !api.check) { f.value = ''; api.say('다시 해 봐요.', 'no', '앞에서 찾은 수와 식, 답을 보고 써요.'); return api.draw(); }
      if (right) api.say('맞았어요!', 'ok'); else { f.value = f.want; api.say(`정답은 ${f.want}${ieyo(f.want)}.`, 'no'); }
      f.lock = true;
      if (api.nextField()) return api.draw();
      finish();
    },
  };
}
