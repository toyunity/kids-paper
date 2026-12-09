// 뒷면 활동 칸. 각 칸은 { filled(), collect(keyOf) → Promise<{ answer, media: [{ name, blob }] }> }를 돌려준다.
import { createPad } from './pad.js';
import { startRecording } from './media.js';
import { mediaName, gradeHanja } from '../logic/paper.js';
import { layoutCrossword, wordCells, checkCrossword, revealWord, syllableBank, clueOrder } from '../logic/crossword.js';
import { esc } from './dom.js';

export const TITLE = { write: '생각 쓰기', trace: '따라 쓰기', opinion: '내 생각은?', imagine: '상상해 보기', draw: '그림 그리기', balance: '둘 중 하나', pick: '골라 보기', crossword: '낱말 퍼즐', hanja: '같은 한자 찾기' };
const MODES = [['pen', '✏️ 펜'], ['keyboard', '⌨️ 글자'], ['voice', '🎙 말']];
const NO_MIC = '마이크를 쓸 수 없어서 펜으로 써요';

// 녹음 칸: 녹음 → 멈추기 → 다시 듣기. 화면을 떠나면 녹음을 멈춘다.
export function recorderField(el, { label = '🎙 녹음하기', maxMs = 60000, onDenied } = {}) {
  let blob = null, rec = null;
  const draw = () => {
    el.innerHTML = rec
      ? `<div class="row"><button type="button" class="stamp-btn" data-stop>■ 멈추기</button><span class="rec-on" aria-live="polite">녹음하고 있어요</span></div>`
      : `<div class="row"><button type="button" data-start>${blob ? '🎙 다시 녹음' : label}</button>${blob ? `<audio controls src="${URL.createObjectURL(blob)}"></audio>` : ''}</div>`;
  };
  el.onclick = async e => {
    if (e.target.closest('[data-stop]')) return rec?.stop();
    if (!e.target.closest('[data-start]') || rec) return;
    try { rec = await startRecording({ maxMs }); } catch { rec = null; return onDenied?.(); }
    addEventListener('hashchange', () => rec?.stop(), { once: true });
    rec.done.then(b => { blob = b.size ? b : blob; rec = null; if (el.isConnected) draw(); });
    draw();
  };
  draw();
  return { get blob() { return blob; }, filled: () => !!blob };
}

// 글쓰기 칸: 펜·글자·말 중 하나. 바꿔도 쓴 내용은 남는다. name(kind, mime) → 미디어 이름
function writeField(el, { input = 'pen', name, height = 240 }) {
  el.classList.add('wf');
  el.innerHTML = `<div class="modes" role="group" aria-label="쓰는 방법">${MODES.map(([m, l]) => `<button type="button" data-mode="${m}">${l}</button>`).join('')}</div>
    <p class="small" data-note hidden></p><div data-field></div>`;
  const field = el.querySelector('[data-field]'), boxes = {};
  let mode, pad, text, voice;
  function set(m, note) {
    mode = m;
    el.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    Object.assign(el.querySelector('[data-note]'), { hidden: !note, textContent: note ?? '' });
    if (!boxes[m]) {
      const b = boxes[m] = field.appendChild(document.createElement('div'));
      if (m === 'pen') pad = createPad(b, { height });
      else if (m === 'keyboard') { b.innerHTML = '<textarea rows="4" aria-label="글자로 쓰기"></textarea>'; text = b.firstChild; }
      else voice = recorderField(b, { onDenied: () => set('pen', NO_MIC) });
    }
    for (const [k, b] of Object.entries(boxes)) b.hidden = k !== m;
  }
  el.querySelector('.modes').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) set(b.dataset.mode); };
  set(input);
  return {
    filled: () => (mode === 'pen' ? !pad.isEmpty() : mode === 'keyboard' ? !!text.value.trim() : voice.filled()),
    async collect(keyOf) {
      if (mode === 'keyboard') return { answer: text.value.trim(), media: [] };
      const blob = mode === 'pen' ? await pad.toBlob() : voice.blob;
      const n = name(mode === 'pen' ? 'draw' : 'voice', blob.type);
      return { answer: keyOf(n), media: [{ name: n, blob }] };
    },
  };
}

// 버튼 묶음에서 하나 고르기
function choose(el, onPick) {
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const group = b.closest('[data-group]') ?? el;
    group.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    onPick(b, Number(b.dataset.v));
  });
}
const CIRCLED = '①②③④⑤⑥⑦⑧⑨';
const TRIES = 3;   // 한 낱말을 이만큼 틀리면 정답을 채워 준다

// 가로세로 낱말 퍼즐: 칸이나 열쇠를 눌러 낱말을 고르고, 글자 조각을 눌러 채운다.
function crossword(body, act) {
  const L = layoutCrossword(act.words);
  if (!L) { body.innerHTML = '<p class="small">퍼즐을 그릴 수 없어요. 이 칸은 넘어가도 돼요.</p>'; return { filled: () => true, collect: async () => ({ answer: null, media: [] }) }; }
  let grid = L.cells.map(r => r.map(() => null)), sel = 0, cur = 0;
  const st = L.words.map(() => ({ ok: false, revealed: false, wrong: 0, mark: '' }));
  const done = w => st[w].ok || st[w].revealed;
  const cellsOf = L.words.map(wordCells);
  const locked = (r, c) => cellsOf.some((cs, w) => done(w) && cs.some(([a, b]) => a === r && b === c));
  const label = w => (L.words[w].dir === 'across' ? `${L.words[w].no}` : CIRCLED[L.words[w].no - 1]);
  const startAt = (r, c) => L.words.map((w, k) => (w.row === r && w.col === c ? label(k) : null)).filter(Boolean).join(' ');
  const clue = dir => clueOrder(L, dir).map(k => `<li><button type="button" class="cw-clue" data-w="${k}"><b>${label(k)}</b> ${esc(L.words[k].clue)} <span data-mark="${k}"></span></button></li>`).join('');
  body.innerHTML = `<p class="prompt-line">열쇠를 읽고 칸을 눌러 글자 조각으로 채워요.</p>
    <div class="cw" style="grid-template-columns: repeat(${L.cols}, var(--cw))">${L.cells.map((row, r) => row.map((ch, c) => (ch
      ? `<button type="button" class="cw-cell" data-r="${r}" data-c="${c}" aria-label="${r + 1}째 줄 ${c + 1}째 칸"><span class="cw-no">${startAt(r, c)}</span><span data-ch></span></button>`
      : '<span></span>')).join('')).join('')}</div>
    <div class="cw-clues"><div><h3>가로 열쇠</h3><ol>${clue('across')}</ol></div><div><h3>세로 열쇠</h3><ol>${clue('down')}</ol></div></div>
    <div class="cw-chips">${syllableBank(L).map(ch => `<button type="button" class="j" data-ch="${esc(ch)}">${esc(ch)}</button>`).join('')}</div>
    <div class="row"><button type="button" data-clear>지우기</button><button type="button" class="stamp-btn" data-check>확인</button></div>
    <p class="small" data-msg aria-live="polite"></p>`;
  const open = w => cellsOf[w].map((p, i) => i).filter(i => !locked(...cellsOf[w][i]));
  function pick(w) { sel = w; const o = open(w); cur = o.find(i => !grid[cellsOf[w][i][0]][cellsOf[w][i][1]]) ?? o[0] ?? 0; draw(); }
  function draw() {
    body.querySelectorAll('.cw-cell').forEach(b => {
      const r = +b.dataset.r, c = +b.dataset.c;
      b.querySelector('[data-ch]').textContent = grid[r][c] ?? '';
      b.classList.toggle('sel', cellsOf[sel].some(([a, d]) => a === r && d === c));
      b.classList.toggle('cur', cellsOf[sel][cur]?.[0] === r && cellsOf[sel][cur]?.[1] === c && !done(sel));
      b.classList.toggle('lock', locked(r, c));
    });
    body.querySelectorAll('.cw-clue').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.w === sel)));
    st.forEach((s, w) => { body.querySelector(`[data-mark="${w}"]`).textContent = s.ok ? '✔' : s.revealed ? '정답을 봤어요' : s.mark; });
  }
  body.addEventListener('click', e => {
    const t = e.target;
    const cl = t.closest('.cw-clue'); if (cl) return pick(+cl.dataset.w);
    const cell = t.closest('.cw-cell');
    if (cell) {
      const r = +cell.dataset.r, c = +cell.dataset.c, ws = cellsOf.map((cs, w) => (cs.some(([a, b]) => a === r && b === c) ? w : -1)).filter(w => w >= 0);
      const pool = ws.some(x => !done(x)) ? ws.filter(x => !done(x)) : ws;   // 아직 안 푼 낱말 먼저
      const w = pool.includes(sel) && pool.length > 1 && cellsOf[sel][cur]?.[0] === r && cellsOf[sel][cur]?.[1] === c ? pool.find(x => x !== sel) : pool.includes(sel) ? sel : pool[0];
      sel = w; cur = cellsOf[w].findIndex(([a, b]) => a === r && b === c); return draw();
    }
    const chip = t.closest('[data-ch]');
    if (chip && chip.tagName === 'BUTTON' && !done(sel)) {
      const o = open(sel); if (!o.length) return;
      if (!o.includes(cur)) cur = o[0];
      const [r, c] = cellsOf[sel][cur]; grid[r][c] = chip.dataset.ch;
      cur = o[(o.indexOf(cur) + 1) % o.length]; st[sel].mark = ''; return draw();
    }
    if (t.closest('[data-clear]')) { for (const i of open(sel)) { const [r, c] = cellsOf[sel][i]; grid[r][c] = null; } cur = open(sel)[0] ?? 0; return draw(); }
    if (t.closest('[data-check]')) {
      const ok = checkCrossword(L, grid);
      ok.forEach((v, w) => {
        if (done(w)) return;
        if (v) { st[w].ok = true; return; }
        const full = cellsOf[w].every(([r, c]) => grid[r][c]);
        st[w].mark = full ? '✗' : '';
        if (full && ++st[w].wrong >= TRIES) { grid = revealWord(L, grid, w); st[w].revealed = true; }
      });
      checkCrossword(L, grid).forEach((v, w) => { if (v && !done(w)) st[w].ok = true; });   // 정답을 채운 칸 덕분에 맞게 된 낱말
      const left = st.filter((s, w) => !done(w)).length;
      body.querySelector('[data-msg]').textContent = left ? `${st.filter(s => s.ok).length}개 맞았어요. 남은 낱말을 채워 볼까요? (세 번 틀리면 정답을 알려 줘요)` : '퍼즐을 다 풀었어요!';
      const next = st.findIndex((s, w) => !done(w)); if (next >= 0 && done(sel)) return pick(next);
      return draw();
    }
  });
  pick(0);
  return { filled: () => st.every((s, w) => done(w)), collect: async () => ({ answer: { words: st.map(s => ({ ok: s.ok, revealed: s.revealed })) }, media: [] }) };
}

// 같은 한자 찾기: 소리가 같은 낱말 가운데 이 한자가 들어간 말을 모두 고른다. 두 번 틀리면 정답과 풀이를 보여 준다.
function hanjaFind(body, act, hanja = []) {
  const h = hanja.find(x => x?.char === act.char);
  const picked = new Set(); let tries = 0, ok = false, revealed = false;
  body.innerHTML = `<div class="hj-card"><span class="hj-char" lang="zh">${esc(act.char)}</span>${h ? `<span class="j">${esc(h.hun)} ${esc(h.eumBase ?? h.eum)}</span>` : ''}</div>
    <p class="prompt-line">이 한자가 들어간 말을 모두 골라 동그라미 해요. 소리는 같아도 뜻이 다른 말이 섞여 있어요.</p>
    <div class="hj-words">${act.words.map((w, j) => `<div class="hj-w"><button type="button" class="j" data-k="${j}" aria-pressed="false">${esc(w)}</button><span class="small" data-note="${j}" hidden>${esc(act.notes?.[j] ?? '')}</span></div>`).join('')}</div>
    <div class="row"><button type="button" class="stamp-btn" data-check>확인</button></div>
    <p class="small" data-msg aria-live="polite"></p>`;
  const msg = body.querySelector('[data-msg]');
  function finish() {
    body.querySelectorAll('[data-k]').forEach(b => {
      const k = +b.dataset.k, right = act.answer.includes(k);
      b.disabled = true; b.classList.toggle('right', right); b.classList.toggle('miss', picked.has(k) && !right); b.setAttribute('aria-pressed', 'false');
    });
    body.querySelectorAll('[data-note]').forEach(n => { n.hidden = !n.textContent; });
    body.querySelector('[data-check]').hidden = true;
  }
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b && !ok && !revealed) { const k = +b.dataset.k; picked.has(k) ? picked.delete(k) : picked.add(k); b.setAttribute('aria-pressed', String(picked.has(k))); msg.textContent = ''; return; }
    if (!e.target.closest('[data-check]') || ok || revealed) return;
    if (!picked.size) { msg.textContent = '먼저 낱말을 골라요.'; return; }
    if (gradeHanja([...picked], act.answer)) { ok = true; msg.textContent = '맞았어요! 🎉'; return finish(); }
    if (++tries < 2) { msg.textContent = '다시 골라 볼까요?'; return; }
    revealed = true; msg.textContent = '정답에 동그라미를 쳤어요. 낱말마다 뜻을 읽어 봐요.'; finish();
  });
  return { filled: () => ok || revealed, collect: async () => ({ answer: { picked: [...picked].sort((a, b) => a - b), ok, revealed }, media: [] }) };
}

const many = list => ({ filled: () => list.every(f => f.filled()), collect: async k => { const rs = []; for (const f of list) rs.push(await f.collect(k)); return { answer: rs.map(r => r.answer), media: rs.flatMap(r => r.media) }; } });

export function renderActivity(el, act, i, { input = 'pen', task = 'paper', hanja } = {}) {
  const nm = panel => (kind, mime) => mediaName(kind, i, panel, mime, task);
  const padField = (box, panel, opts) => {
    const pad = createPad(box, opts);
    return { filled: () => !pad.isEmpty(), collect: async k => { const blob = await pad.toBlob(); const n = nm(panel)('draw', blob.type); return { answer: k(n), media: [{ name: n, blob }] }; } };
  };
  el.innerHTML = `<h2>${TITLE[act.type]}</h2>
    ${act.prompt || act.q ? `<p class="prompt-line">${esc(act.prompt ?? act.q)} <button type="button" class="say" data-say="${esc(act.prompt ?? act.q)}" aria-label="읽어주기" hidden>🔊</button></p>` : ''}
    ${act.example ? `<p class="owl-say"><span aria-hidden="true">🦉</span> 예를 들면, ${esc(act.example)}</p>` : ''}
    <div class="act-body"></div>`;
  const body = el.querySelector('.act-body');
  switch (act.type) {
    case 'write': return writeField(body, { input, name: nm(null) });
    case 'trace': return padField(body, null, { traceText: act.text, height: 240 });
    case 'draw': {
      body.className = `act-body panels n${act.panels}`;
      body.innerHTML = Array.from({ length: act.panels }, (_, p) => `<div class="panel">${act.panels > 1 ? `<span class="panel-no j">${p + 1}</span>` : ''}<div></div></div>`).join('');
      return many([...body.querySelectorAll('.panel > div')].map((b, p) => padField(b, p, { height: act.panels > 1 ? 260 : 340 })));
    }
    case 'imagine': {
      body.innerHTML = act.items.map(it => `<div class="imagine"><h3>${esc(it)}</h3><div></div></div>`).join('');
      return many([...body.querySelectorAll('.imagine > div')].map((b, j) => writeField(b, { input, name: nm(j), height: 180 })));
    }
    case 'opinion': {
      body.innerHTML = `<div class="sides" data-group>${act.sides.map((s, j) => `<button type="button" class="side-btn" data-v="${j}" aria-pressed="false">${esc(s)}</button>`).join('')}</div>
        <h3>왜냐하면…</h3><div data-why></div>`;
      let side = null;
      choose(body.querySelector('.sides'), (_, v) => { side = v; });
      const why = writeField(body.querySelector('[data-why]'), { input, name: nm(null), height: 200 });
      return { filled: () => side != null && why.filled(), collect: async k => { const r = await why.collect(k); return { answer: { side, why: r.answer }, media: r.media }; } };
    }
    case 'balance': {
      body.innerHTML = act.pairs.map(([a, b]) => `<div class="bal" data-group><button type="button" data-v="0" aria-pressed="false">${esc(a)}</button><span class="j" aria-hidden="true">vs</span><button type="button" data-v="1" aria-pressed="false">${esc(b)}</button></div>`).join('');
      const picks = act.pairs.map(() => null);
      choose(body, (b, v) => { picks[[...body.children].indexOf(b.closest('.bal'))] = v; });
      return { filled: () => picks.every(p => p != null), collect: async () => ({ answer: [...picks], media: [] }) };
    }
    case 'crossword': return crossword(body, act);
    case 'hanja': return hanjaFind(body, act, hanja);
    case 'pick': {
      body.innerHTML = `<div class="emojis" data-group>${act.options.map((o, j) => `<button type="button" class="emoji-btn" data-v="${j}" aria-pressed="false">${esc(o)}</button>`).join('')}</div>`;
      let v = null;
      choose(body, (_, x) => { v = x; });
      return { filled: () => v != null, collect: async () => ({ answer: v, media: [] }) };
    }
  }
  return { filled: () => true, collect: async () => ({ answer: null, media: [] }) };
}
