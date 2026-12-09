// 연산 화면: times(구구단 3분), muldiv(3학년 연산: 덧셈·뺄셈 10 또는 곱셈 10 + 나눗셈 5, 세로셈), calc(1학년·유아 셈하기)
import { makeRng, pickTimesFact, recordTimes, isMastered, sessionPlan, updateLevels, lockStage } from '../logic/drills.js';
import { doneTask } from '../logic/stamps.js';
import { todayStr } from '../logic/dates.js';
import { esc } from '../ui/dom.js';
import { enqueueDay } from '../sync.js';

const TITLE = { times: '구구단', muldiv: '연산', calc: '셈하기' };
const TIMES_MS = 3 * 60 * 1000;
const SHAPE_SVG = {
  동그라미: '<circle cx="60" cy="60" r="48"/>',
  세모: '<path d="M60 12 L110 104 L10 104 Z"/>',
  네모: '<rect x="14" y="14" width="92" height="92"/>',
};

export function render(el, ctx) {
  const kind = ctx.params.kind;
  if (!TITLE[kind] || !ctx.kid) return ctx.go('#/');
  const kid = ctx.kid, rec = ctx.state.records[kid.id];
  const rng = makeRng(Date.now() % 2147483647);
  el.innerHTML = `
    <header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">${TITLE[kind]}</h1><span id="meta" class="j" style="font-size:24px;min-width:90px;text-align:right"></span></header>
    <div class="drill">
      <div><div class="sheet drill-q" id="q"></div><p id="fb" class="fb" aria-live="polite"></p></div>
      <div class="numpad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
        <button data-k="del" aria-label="지우기">지우기</button><button data-k="0">0</button><button data-k="ok" class="ok">확인</button></div>
    </div>`;
  const $ = s => el.querySelector(s);
  const alive = () => $('#q')?.isConnected;
  $('#home').onclick = () => ctx.go('#/');

  let stats = rec.drills.times?.stats ?? {};
  const plan = kind === 'times' ? null : sessionPlan(kid.level, rec.drills, rng);
  let i = 0, correct = 0, total = 0, mulOk = 0, divOk = 0, busy = false, finished = false;
  let cur, fields, active, t0;
  const deadline = Date.now() + TIMES_MS;

  // 입력 칸: rtl은 오른쪽(일의 자리)부터 채운다(세로셈)
  const field = (len, rtl = false) => ({ len, rtl, value: '' });

  function next() {
    if (!alive()) return;
    if (kind === 'times' ? Date.now() >= deadline : i >= plan.length) return finish();
    cur = kind === 'times' ? { kind: 'times', ...pickTimesFact(stats, rng) } : plan[i];
    if (kind !== 'times') $('#meta').textContent = `${i + 1} / ${plan.length}`;
    fields = cur.kind === 'mul' || cur.kind === 'addsub' ? [field(String(cur.answer).length, true)]
      : cur.kind === 'div' ? (rec.drills.div?.level === 'd2r' ? [field(2), field(1)] : [field(2)])
      : cur.choices ? [] : [field(cur.kind === 'times' ? 2 : 3)];
    active = 0; t0 = Date.now();
    $('#fb').textContent = ''; $('#fb').className = 'fb';
    $('#pad').hidden = !fields.length;
    draw();
  }

  const box = (f, idx) => {
    const n = f.len, cells = [];
    for (let j = 0; j < n; j++) cells.push(f.rtl ? f.value[n - 1 - j] ?? '' : f.value[j] ?? '');
    return `<button class="slots ${idx === active ? 'on' : ''}" data-f="${idx}" aria-label="답 칸">${cells.map(c => `<span>${c}</span>`).join('')}</button>`;
  };
  const digits = n => String(n).split('').map(d => `<span>${d}</span>`).join('');

  function draw() {
    const q = $('#q'), p = cur;
    if (p.kind === 'times') q.innerHTML = `<div class="big">${p.a} × ${p.b} = ${box(fields[0], 0)}</div>`;
    else if (p.kind === 'mul' || p.kind === 'addsub') q.innerHTML = `<div class="vert">
        <div class="vrow">${digits(p.a)}</div><div class="vrow"><span class="op">${{ mul: '×', '+': '+', '-': '−' }[p.op ?? p.kind]}</span>${digits(p.b)}</div>
        <div class="vline"></div><div class="vrow">${box(fields[0], 0)}</div></div>`;
    else if (p.kind === 'div') q.innerHTML = `<div class="big">${p.a} ÷ ${p.b} = ${box(fields[0], 0)}${fields[1] ? ` <span class="small">나머지</span> ${box(fields[1], 1)}` : ''}</div>`;
    else q.innerHTML = `<p class="prompt">${esc(p.prompt)}</p>${visual(p)}${p.choices
      ? `<div class="choices">${p.choices.map((c, k) => `<button data-c="${k}">${esc(c)}</button>`).join('')}</div>`
      : `<div class="big">${box(fields[0], 0)}</div>`}`;
    q.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { active = +b.dataset.f; draw(); });
    q.querySelectorAll('[data-c]').forEach(b => b.onclick = () => submit(+b.dataset.c));
  }

  function visual(p) {
    const things = xs => `<div class="things">${xs.map(t => `<span>${t}</span>`).join('')}</div>`;
    if (p.kind === 'count') return things(p.visual);
    if (p.kind === 'moreLess') return `<div class="sides">${p.visual.map(things).join('')}</div>`;
    if (p.kind === 'shape') return `<svg class="shape" viewBox="0 0 120 120" role="img" aria-label="모양">${SHAPE_SVG[p.visual]}</svg>`;
    return '';
  }

  $('#pad').onclick = e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k || busy || !fields.length) return;
    const f = fields[active];
    if (k === 'ok') return submit();
    if (k === 'del') f.value = f.value.slice(0, -1);
    else if (f.value.length < f.len) f.value += k;
    draw();
  };

  function check(choice) {
    const p = cur, num = s => (s === '' ? NaN : Number(s));
    if (p.kind === 'mul' || p.kind === 'addsub') return fields[0].value.split('').reverse().join('') === String(p.answer);
    if (p.kind === 'div') return num(fields[0].value) === p.answer.q && (!fields[1] || num(fields[1].value) === p.answer.r);
    if (p.choices) return typeof p.choices[0] === 'number' ? p.choices[choice] === p.answer : choice === p.answer;
    return num(fields[0].value) === (p.kind === 'times' ? p.a * p.b : p.answer);
  }
  function answerText() {
    const p = cur;
    if (p.kind === 'times') return p.a * p.b;
    if (p.kind === 'div') return p.answer.r ? `${p.answer.q}, 나머지 ${p.answer.r}` : p.answer.q;
    if (p.choices && typeof p.choices[0] !== 'number') return p.choices[p.answer];
    return p.answer;
  }

  function submit(choice) {
    if (busy) return;
    if (fields.length && fields.some(f => f.value === '')) return;
    busy = true;
    const ok = check(choice);
    total++; if (ok) correct++;
    if (ok && cur.kind === 'mul') mulOk++;
    if (ok && cur.kind === 'div') divOk++;
    if (cur.kind === 'times') stats = recordTimes(stats, cur.key, ok, Date.now() - t0);
    const fb = $('#fb');
    fb.textContent = ok ? '맞았어요!' : `정답은 ${answerText()}`;
    fb.className = ok ? 'fb ok' : 'fb no';
    setTimeout(() => { busy = false; i++; next(); }, ok ? 700 : 2000);
  }

  async function finish() {
    if (finished) return;
    finished = true;
    let drills = rec.drills;
    if (kind === 'times') drills = { ...drills, times: { ...drills.times, stats } };
    else if (kind === 'muldiv') drills = updateLevels(drills, plan[0].kind === 'addsub' ? { addsub: correct / total } : { mul: mulOk / 10, div: divOk / 5 });
    else drills = updateLevels(drills, { calc: correct / Math.max(1, total) });
    if (kid.level === 'grade3') drills = lockStage(drills);   // 섞기 통과 + 별 8개가 된 순간을 남긴다 (구구단 쪽에서 별을 채워도)
    const kidRec = doneTask({ ...rec, drills }, ctx.params.date ?? todayStr(), kind, { correct, total }, new Date().toISOString());
    const date = ctx.params.date ?? todayStr();
    await ctx.save(enqueueDay({ ...ctx.state, records: { ...ctx.state.records, [kid.id]: kidRec } }, kid.id, date));
    const stars = kind === 'times' ? `<div class="stars">${[2, 3, 4, 5, 6, 7, 8, 9].map(d =>
      `<span class="${isMastered(stats, d) ? 'got' : ''}">${d}단 ${isMastered(stats, d) ? '★' : '☆'}</span>`).join('')}</div>
      <p class="small">★은 9문제를 모두 3초 안에 맞힌 단이에요.</p>` : '';
    el.querySelector('.drill').innerHTML = `<div class="sheet stack" style="grid-column:1/-1">
      <h2>${total}문제 중 ${correct}개 맞혔어요</h2>${stars}
      <div><button class="primary" id="back">홈으로</button></div></div>`;
    $('#meta').textContent = '';
    $('#back').onclick = () => ctx.go('#/');
  }

  if (kind === 'times') {
    const tick = setInterval(() => {
      if (!alive()) return clearInterval(tick);
      const left = Math.max(0, deadline - Date.now());
      $('#meta').textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
      if (!left) { clearInterval(tick); if (!busy) finish(); }   // 시간이 끝나면 풀던 문제는 세지 않고 끝낸다
    }, 250);
  }
  next();
}
