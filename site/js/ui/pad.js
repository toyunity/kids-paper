// 펜슬 손글씨·그림 패드. 펜슬을 한 번이라도 쓰면 손가락(손바닥) 터치는 무시한다.
import { esc } from './dom.js';

// ponytail: 펜을 한 번 쓰면 그 기기는 손가락 그리기 불가 — 부모 모드에 초기화 버튼
export const acceptPointer = (pointerType, penSeen) => !(penSeen && pointerType === 'touch');
const PEN_KEY = 'penSeen';
export const resetPenSeen = () => localStorage.removeItem(PEN_KEY);

const COLORS = [['남색', '#1E2B4A'], ['빨강', '#D93A2B'], ['파랑', '#2F6FDB']];
const ICON = {
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
  eraser: '<path d="M8 20h12"/><path d="M4 15l9-9 6 6-8 8H8z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
};
const icon = k => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

export function createPad(container, { traceText, height = 360 } = {}) {
  container.innerHTML = `
    <div class="pad">
      <div class="pad-tools">
        <button type="button" data-tool="pen" aria-label="연필" aria-pressed="true">${icon('pen')}</button>
        <button type="button" data-tool="eraser" aria-label="지우개" aria-pressed="false">${icon('eraser')}</button>
        <button type="button" data-undo aria-label="되돌리기">${icon('undo')}</button>
        ${COLORS.map(([name, c], i) => `<button type="button" class="swatch" data-color="${c}" aria-label="${name}" aria-pressed="${i === 0}" style="background:${c}"></button>`).join('')}
      </div>
      <div class="pad-area" style="height:${height}px">
        ${traceText ? `<div class="pad-trace" aria-hidden="true">${esc(traceText)}</div>` : ''}
        <canvas aria-label="그리는 칸"></canvas>
      </div>
    </div>`;
  const canvas = container.querySelector('canvas'), g = canvas.getContext('2d');
  let strokes = [], cur = null, tool = 'pen', color = COLORS[0][1];
  let penSeen = localStorage.getItem(PEN_KEY) === 'true';

  const width = (s, p) => (s.tool === 'eraser' ? 28 : 3.5 * (0.6 + (p ?? 0.5)));
  function segment(s, a, b) {
    g.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    g.strokeStyle = s.color; g.lineWidth = width(s, b.p); g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  function redraw() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes) s.points.forEach((pt, i) => segment(s, s.points[Math.max(0, i - 1)], pt));
  }
  function resize() {
    const dpr = devicePixelRatio || 1, r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  const point = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pointerType === 'pen' ? e.pressure : 0.5 }; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen' && !penSeen) { penSeen = true; localStorage.setItem(PEN_KEY, 'true'); }
    if (cur || !acceptPointer(e.pointerType, penSeen)) return;
    canvas.setPointerCapture(e.pointerId);
    cur = { id: e.pointerId, tool, color, points: [point(e)] };
    strokes.push(cur);
    segment(cur, cur.points[0], cur.points[0]);
  });
  canvas.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) {
      const pt = point(ev), last = cur.points[cur.points.length - 1];
      cur.points.push(pt); segment(cur, last, pt);
    }
  });
  const end = e => { if (cur && e.pointerId === cur.id) cur = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  const press = (sel, on) => container.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String(on(b))));
  const api = {
    setTool(t) { tool = t; press('[data-tool]', b => b.dataset.tool === t); },
    setColor(c) { color = c; api.setTool('pen'); press('[data-color]', b => b.dataset.color === c); },
    undo() { strokes.pop(); redraw(); },
    clear() { strokes = []; redraw(); },
    isEmpty: () => strokes.length === 0,
    toBlob() {
      if (!canvas.width) resize();   // 숨겨져 있다가 막 보인 경우 크기부터 맞춘다
      const out = document.createElement('canvas');
      out.width = canvas.width; out.height = canvas.height;
      const o = out.getContext('2d');
      o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height); o.drawImage(canvas, 0, 0);
      return new Promise(res => out.toBlob(res, 'image/jpeg', 0.7));
    },
  };
  container.querySelector('.pad-tools').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) api.setTool(b.dataset.tool);
    else if (b.dataset.color) api.setColor(b.dataset.color);
    else if ('undo' in b.dataset) api.undo();
  };
  return api;
}
