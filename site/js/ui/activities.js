// 뒷면 활동 칸. 각 칸은 { filled(), collect(keyOf) → Promise<{ answer, media: [{ name, blob }] }> }를 돌려준다.
import { createPad } from './pad.js';
import { startRecording } from './media.js';
import { mediaName } from '../logic/paper.js';
import { esc } from './dom.js';

const TITLE = { write: '생각 쓰기', trace: '따라 쓰기', opinion: '내 생각은?', imagine: '상상해 보기', draw: '그림 그리기', balance: '둘 중 하나', pick: '골라 보기' };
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
const many = list => ({ filled: () => list.every(f => f.filled()), collect: async k => { const rs = []; for (const f of list) rs.push(await f.collect(k)); return { answer: rs.map(r => r.answer), media: rs.flatMap(r => r.media) }; } });

export function renderActivity(el, act, i, { input = 'pen', task = 'paper' } = {}) {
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
    case 'pick': {
      body.innerHTML = `<div class="emojis" data-group>${act.options.map((o, j) => `<button type="button" class="emoji-btn" data-v="${j}" aria-pressed="false">${esc(o)}</button>`).join('')}</div>`;
      let v = null;
      choose(body, (_, x) => { v = x; });
      return { filled: () => v != null, collect: async () => ({ answer: v, media: [] }) };
    }
  }
  return { filled: () => true, collect: async () => ({ answer: null, media: [] }) };
}
