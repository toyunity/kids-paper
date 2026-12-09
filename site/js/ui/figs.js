// 수학 그림 틀(스펙 6.4): 수 모형(blocks)과 세로셈(vertical). DOM 없이 SVG 문자열만 만든다.
// frame 번호까지 나온 이름을 차례로 적용한 상태를 그린다. 이름의 순서는 수업 파일이 정한다.
// 이번 frame에 새로 생긴 것에는 class "in"을 달아 CSS 전환으로 나타나게 한다(app.css).

const PL = ['ones', 'tens', 'hundreds', 'thousands'];
const KO = ['일', '십', '백'];
const dig = (n, i) => Math.floor(n / 10 ** i) % 10;
const len = n => String(n).length;
const r = Math.round;
const text = (x, y, t, cls) => `<text x="${r(x)}" y="${r(y)}" class="${cls}" text-anchor="middle">${t}</text>`;
const svg = (w, h, label, body) => `<svg class="fig" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">${body}</svg>`;

// 세로셈 자리 계산(일의 자리부터). borrowIn: 아랫자리에 1을 빌려 줌, borrowOut: 윗자리에서 10을 빌려 옴
export function columnSteps(a, b, op) {
  const answer = op === '-' ? a - b : a + b, places = [];
  for (let i = 0, c = 0; i < len(Math.max(a, b, answer)); i++) {
    const top = dig(a, i), bottom = dig(b, i), cin = c;
    if (op === '-') {
      c = top - cin < bottom ? 1 : 0;
      const topAfter = top - cin + 10 * c;
      places.push({ place: PL[i], top, bottom, digit: topAfter - bottom, carryIn: 0, carryOut: 0, borrowIn: cin, borrowOut: c, topAfter });
    } else {
      const s = top + bottom + cin;
      c = s >= 10 ? 1 : 0;
      places.push({ place: PL[i], top, bottom, digit: s % 10, carryIn: cin, carryOut: c, borrowIn: 0, borrowOut: 0, topAfter: top });
    }
  }
  return { answer, places };
}

export function figHtml(fig, frame = 0) {
  const frames = fig.frames ?? ['show'], k = Math.min(Math.max(frame | 0, 0), frames.length - 1);
  return (fig.fig === 'vertical' ? vertical : blocks)(fig, frames, k);
}

const opText = fig => fig.b == null ? '' : ` ${fig.op === '-' ? '빼기' : '더하기'} ${+fig.b}`;

// ── 세로셈 ──
function vertical(fig, frames, k) {
  const a = +fig.a, b = +fig.b, minus = fig.op === '-', { answer, places } = columnSteps(a, b, fig.op), n = places.length;
  // frame j까지 했을 때 자리마다 [답을 썼나, 지금 윗수]. 천의 자리는 백의 자리 단계에 같이 쓴다(마지막 단계 = 남은 윗자리 전체).
  // 받아내림: 자리는 제 단계에서 빌려 온다. 0이 빌려 줄 때는 아랫자리 단계에서 미리 빌려 온다(302 − 158의 십의 자리 0 → 9).
  const at = j => {
    const seen = new Set(frames.slice(0, j + 1));
    let got = 0;
    return places.map((p, i) => {
      const did = seen.has('result') || seen.has(PL[Math.min(i, 2)]), lent = p.borrowIn && got;
      got = p.borrowOut && (p.top - p.borrowIn < 0 ? lent : did);
      return { did, top: p.top - lent + 10 * got };
    });
  };
  const s = at(k), was = k > 0 ? at(k - 1) : s, fresh = (i, key) => was[i][key] !== s[i][key] ? ' in' : '';
  const W = 70, X = i => 20 + (n - i) * W + W / 2, Y = { mark: 62, a: 140, b: 214, line: 238, ans: 306 };
  let out = '';
  const ci = PL.indexOf(frames[k]);
  if (ci >= 0) { const hi = ci === 2 ? n - 1 : ci; out += `<rect class="now-v" x="${X(hi) - 32}" y="24" width="${(hi - ci) * W + 64}" height="${Y.ans - 6}" rx="10"/>`; }
  places.forEach((p, i) => {
    const x = X(i);
    if (i < len(a)) {
      out += text(x, Y.a, p.top, 'dig');
      if (s[i].top !== p.top) {   // 윗수를 줄로 지우고 위에 고쳐 쓴다(맨 앞이 0이 되면 0은 안 쓴다)
        out += `<line class="strike${fresh(i, 'top')}" x1="${x - 18}" y1="${Y.a + 4}" x2="${x + 18}" y2="${Y.a - 42}"/>`;
        if (s[i].top || i < len(a) - 1) out += text(x, Y.mark, s[i].top, `sm${fresh(i, 'top')}`);
      }
    }
    if (i < len(b)) out += text(x, Y.b, p.bottom, 'dig');
    if (!minus && p.carryIn && s[i - 1].did && i < Math.max(len(a), len(b))) out += text(x, Y.mark, 1, `sm${fresh(i - 1, 'did')}`);
    if (s[i].did && i < len(answer)) out += text(x, Y.ans, p.digit, `dig${fresh(i, 'did')}`);
  });
  out += text(X(n), Y.b, minus ? '−' : '+', 'dig') + `<line class="rule" x1="${X(n) - 30}" y1="${Y.line}" x2="${X(0) + 32}" y2="${Y.line}"/>`;
  return svg((n + 1) * W + 40, 330, `세로셈: ${a}${opText(fig)}`, out);
}

// ── 수 모형 ──
// 모형 하나: 일 큐브 12×12, 십 막대 12×80(8칸), 백 판 80×80(8칸 줄) — 시안과 같은 모양
const BLOCK = ['one', 'ten', 'hundred'];
const SIZE = [[12, 12], [12, 80], [80, 80]];
const lines = (f, n = 9) => Array.from({ length: n }, (_, i) => f(8 * i + 8)).join('');
const GRID = ['', lines(v => `M0 ${v}h12`), lines(v => `M${v} 0v80M0 ${v}h80`)];
// 쌓는 자리: 일은 5개씩 두 줄(10개 묶음), 십은 한 줄 10개(5개마다 띄움), 백은 한 줄 5개
const GROUP = [10, 10, 5];
const spot = (c, q) => c === 0 ? [q % 5 * 18, Math.floor(q / 5) * 18 + Math.floor(q / 10) * 10]
  : c === 1 ? [q % 10 * 20 + (q % 10 >= 5 ? 10 : 0), Math.floor(q / 10) * 92]
  : [q % 5 * 88, Math.floor(q / 5) * 88];
const lay = (c, items) => { let q = 0; return items.map(it => { if (it.brk && q % GROUP[c]) q += GROUP[c] - q % GROUP[c]; return spot(c, q++); }); };
const extent = (c, items) => lay(c, items).reduce(([w, h], [x, y]) => [Math.max(w, x + SIZE[c][0]), Math.max(h, y + SIZE[c][1])], [0, 0]);
const count = (n, c) => c === 2 ? Math.floor(n / 100) : dig(n, c);
const many = (n, o = {}) => Array.from({ length: Math.max(0, n) }, () => ({ ...o }));

// frame k까지 적용한 모형 상태. 자리마다 a·b 줄, 모은 더미 m, 받아올린 모형 up. 모형: { y: 노랑, x: 뺌, ghost: 빌려 줌, box, in }
function blockState(fig, frames, k) {
  const a = +fig.a, b = +(fig.b ?? 0), op = fig.op;
  const cols = [0, 1, 2].map(c => ({ a: many(count(a, c)), b: op === '+' ? many(count(b, c)) : [], m: null, up: [] }));
  const gather = (col, now) => { if (col.m) return; col.m = [...col.a, ...col.b, ...col.up]; col.a = []; col.b = []; col.up = []; if (now) col.m.forEach(it => { it.in = true; }); };
  let note = {}, ans = null;
  // 자리 c의 모형 1개를 아랫자리 10개(노랑)로 푼다. 빌려 줄 것이 없으면 윗자리에서 먼저 풀어 온다(0에서 받아내림, 세로셈과 같게)
  const borrow = (c, now) => {
    const col = cols[c], live = () => col.a.findLastIndex(it => !it.ghost && !it.x);
    if (live() < 0 && cols[c + 1]) borrow(c + 1, now);
    const i = live();
    if (i < 0) return;   // 위에도 없으면 아무것도 만들지 않는다
    if (now) col.a[i].ghost = true; else col.a.splice(i, 1);
    const low = cols[c - 1];   // 풀린 10개는 앞에 한 묶음으로 놓고, 있던 모형은 다음 줄로
    low.a = [...many(10, { y: true, in: now, box: now }), ...low.a.map((it, j) => ({ ...it, brk: !j }))];
    if (now) note.moves.push([c, c - 1]);
  };
  frames.slice(0, k + 1).forEach((f, i) => {
    const now = i === k, c = PL.indexOf(f.replace(/^\w+-/, '')), col = cols[c];
    if (f === 'result') {
      ans = op === '-' ? a - b : a + b;
      cols.forEach((col, c) => Object.assign(col, { a: [], b: [], up: [], m: many(count(ans, c), { in: now }) }));
    } else if (!col) return;
    else if (f.startsWith('carry-') && c < 2) {   // 10개를 묶어 윗자리 모형 1개(노랑)로
      gather(col, now);
      if (now) col.m.slice(0, 10).forEach(it => { it.box = true; }); else col.m.splice(0, 10);
      const up = cols[c + 1];
      (up.m ?? up.up).push({ y: true, in: now });
      if (now) note = { moves: [[c, c + 1]] };
    } else if (f.startsWith('borrow-') && c > 0) {
      if (now) note = { moves: [] };
      borrow(c, now);
    } else if (op === '+') {   // 두 수의 그 자리 모형을 모은다
      gather(col, now);
      if (now) note = { at: c, hi: true, cap: `${count(a, c)} + ${count(b, c)}${col.m.some(it => it.y) ? ' + 1' : ''} = ${col.m.length}` };
    } else if (op === '-') {   // 빼는 수만큼 앞에서부터 지운다(풀어 온 10개에서 먼저 뺀다)
      const live = col.a.filter(it => !it.x && !it.ghost), d = count(b, c), ok = live.length >= d;
      if (ok) live.slice(0, d).forEach(it => { it.x = true; it.xin = now; });
      if (now) note = { at: c, hi: true, cap: ok ? `${live.length} − ${d} = ${live.length - d}` : `${live.length} < ${d}` };
    } else if (now) note = { at: c, hi: true, cap: `${KO[c]} ${count(a, c)}개 = ${count(a, c) * 10 ** c}` };
  });
  return { cols, note, ans };
}

function blocks(fig, frames, k) {
  // 크기는 모든 frame 중 가장 큰 것으로 정한다: [다음]을 눌러도 그림 크기가 그대로다
  const states = frames.map((_, i) => blockState(fig, frames, i)), { cols, note, ans } = states[k];
  const most = (c, rows, axis) => Math.max(0, ...states.flatMap(s => rows.map(row => extent(c, s.cols[c][row] ?? [])[axis])));
  const tall = row => Math.max(...[0, 1, 2].map(c => most(c, [row], 1)));
  const W = [0, 1, 2].map(c => Math.max(120, most(c, ['a', 'b', 'm', 'up'], 0)));
  const hUp = tall('up'), hA = Math.max(80, tall('a')), hB = fig.op === '+' ? Math.max(80, tall('b')) : 0;
  const X = [0, 0, 24], gap = 44;
  X[1] = X[2] + W[2] + gap; X[0] = X[1] + W[1] + gap;
  const xL = X[0] + W[0] + gap, yUp = 60;
  const yA = yUp + (hUp ? hUp + 28 : 0) + (frames.some(f => f.startsWith('borrow-')) ? 40 : 0), yB = yA + hA + 24;   // 40: 받아내림 화살표 자리
  const bottom = yA + Math.max(hA + (hB ? 24 + hB : 0), tall('m'));
  let back = '', out = '', marks = '';
  const pos = [];   // 상자·화살표를 그릴 자리
  if (note.hi) back += `<rect class="now" x="${X[note.at] - 14}" y="10" width="${W[note.at] + 28}" height="${bottom + 4}" rx="12"/>`;
  [2, 1, 0].forEach(c => {
    back += text(X[c] + W[c] / 2, 38, KO[c], 'hd');
    const [w, h] = SIZE[c];
    for (const [row, y0] of [['up', yUp], ['a', yA], ['b', yB], ['m', yA]]) {
      const items = cols[c][row] ?? [];
      lay(c, items).forEach(([dx, dy], j) => {
        const it = items[j], x = X[c] + dx, y = y0 + dy;
        pos.push({ c, it, x, y, w, h });
        if (it.ghost) return void (out += `<rect class="ghost in" x="${x}" y="${y}" width="${w}" height="${h}"/>`);
        const cls = [it.y && 'new', it.x && 'x', it.in && 'in'].filter(Boolean).join(' ');
        out += `<g data-block="${BLOCK[c]}" class="${cls}" transform="translate(${x} ${y})"><rect width="${w}" height="${h}"/>${GRID[c] && `<path d="${GRID[c]}"/>`}</g>`;
        const s = Math.min(h, w + 6) / 2;
        if (it.x) marks += `<line class="strike${it.xin ? ' in' : ''}" x1="${x - 3}" y1="${y + h / 2 + s}" x2="${x + w + 3}" y2="${y + h / 2 - s}"/>`;
      });
    }
  });
  for (const [from, to] of note.moves ?? []) {   // 묶음 상자와 화살표: 받아올림은 묶는 자리, 받아내림은 받는 자리에 상자
    const box = pos.filter(p => p.c === (to > from ? from : to) && p.it.box);
    if (!box.length) continue;
    const bx = Math.min(...box.map(p => p.x)) - 7, by = Math.min(...box.map(p => p.y)) - 7;
    const bw = Math.max(...box.map(p => p.x + p.w)) + 7 - bx, bh = Math.max(...box.map(p => p.y + p.h)) + 7 - by;
    marks += `<rect class="box in" x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10"/>`;
    if (to > from) {   // 받아올림: 묶음 위에서 윗자리 노랑 모형으로
      const t = pos.find(p => p.c === to && p.it.y && p.it.in);
      if (t) marks += arrow(bx + bw / 2, by - 6, bx + bw / 2, t.y + t.h / 2, t.x + t.w + 12, t.y + t.h / 2);
    } else {   // 받아내림: 빌려 준 모형 위에서 풀린 10개 위로
      const g = pos.find(p => p.c === from && p.it.ghost), sx = g?.x + g?.w / 2, sy = g?.y - 6, ex = bx + bw / 2;
      if (g) marks += arrow(sx, sy, (sx + ex) / 2, Math.min(sy, by) - 56, ex, by - 4);
    }
  }
  if (note.moves?.length) {   // 설명은 움직인 자리들 가운데에
    const cs = note.moves.flat(), mid = c => X[c] + W[c] / 2;
    note.cap = note.moves.map(([f, t]) => t > f ? `${KO[f]} 10개 → ${KO[t]} 1개` : `${KO[f]} 1개 → ${KO[t]} 10개`).join(', ');
    note.x = (mid(Math.max(...cs)) + mid(Math.min(...cs))) / 2;
  }
  const lab = (y, t) => text(xL + 64, y, t, 'num');
  if (ans != null) out += lab(yA + hA / 2 + 14, ans);
  else {
    out += lab(yA + hA / 2 + (fig.op === '-' ? -6 : 14), +fig.a);
    if (fig.b != null) out += fig.op === '+' ? lab(yB + hB / 2 + 14, `+ ${+fig.b}`) : lab(yA + hA / 2 + 40, `− ${+fig.b}`);
  }
  if (note.cap) marks += text(note.x ?? X[note.at] + W[note.at] / 2, bottom + 50, note.cap, 'cap in');
  return svg(xL + 140, bottom + 70, `수 모형: ${+fig.a}${opText(fig)}`, back + out + marks);
}

// 휜 화살표(빨강). 끝 촉은 path로 그린다(문서에 그림이 여럿이어도 id가 겹치지 않게)
function arrow(sx, sy, cx, cy, ex, ey) {
  const d = Math.hypot(ex - cx, ey - cy) || 1, ux = (ex - cx) / d, uy = (ey - cy) / d;
  const p = (x, y) => `${r(x)} ${r(y)}`;
  return `<path class="arrow in" d="M${p(sx, sy)}Q${p(cx, cy)} ${p(ex - ux * 8, ey - uy * 8)}"/>`
    + `<path class="head in" d="M${p(ex + ux * 4, ey + uy * 4)}L${p(ex - ux * 14 - uy * 9, ey - uy * 14 + ux * 9)}L${p(ex - ux * 14 + uy * 9, ey - uy * 14 - ux * 9)}Z"/>`;
}
