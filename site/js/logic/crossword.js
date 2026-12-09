// 가로세로 낱말 퍼즐: 낱말 목록으로 판을 결정적으로 배치하고 채점한다. 앱과 검사기가 같이 쓴다.
const MAX = 9;   // 판 크기 상한 (가로·세로 칸 수)
const STEP = { across: [0, 1], down: [1, 0] };

export const wordCells = w => [...w.answer].map((_, i) => [w.row + STEP[w.dir][0] * i, w.col + STEP[w.dir][1] * i]);

// 첫 낱말은 가로로, 다음 낱말은 주어진 차례대로 이미 놓인 낱말과 같은 글자에서 직각으로 겹쳐 놓는다.
// 겹치지 않는 칸은 옆이 비어 있어야 하고(엉뚱한 낱말이 생기지 않게), 낱말 앞뒤 칸도 비어 있어야 한다.
// 하나라도 놓을 수 없거나 판이 9×9를 넘으면 null.
export function layoutCrossword(words) {
  if (!Array.isArray(words) || !words.length) return null;
  const cell = new Map();   // "r,c" → { ch, dirs: Set }
  const get = (r, c) => cell.get(`${r},${c}`);
  const placed = [];

  function fits(chars, r, c, dir) {
    const [dr, dc] = STEP[dir];
    if (get(r - dr, c - dc) || get(r + dr * chars.length, c + dc * chars.length)) return false;
    let crosses = 0;
    for (let i = 0; i < chars.length; i++) {
      const rr = r + dr * i, cc = c + dc * i, cur = get(rr, cc);
      if (cur) {
        if (cur.ch !== chars[i] || cur.dirs.has(dir)) return false;
        crosses++;
      } else if (get(rr + dc, cc + dr) || get(rr - dc, cc - dr)) return false;
    }
    return crosses > 0;
  }
  function place(w, chars, r, c, dir) {
    const [dr, dc] = STEP[dir];
    chars.forEach((ch, i) => {
      const k = `${r + dr * i},${c + dc * i}`;
      const cur = cell.get(k) ?? { ch, dirs: new Set() };
      cur.dirs.add(dir);
      cell.set(k, cur);
    });
    placed.push({ answer: w.answer, clue: w.clue, row: r, col: c, dir });
  }

  const first = words[0];
  place(first, [...first.answer], 0, 0, 'across');
  for (const w of words.slice(1)) {
    const chars = [...w.answer];
    let done = false;
    for (const p of placed) {
      const dir = p.dir === 'across' ? 'down' : 'across', [dr, dc] = STEP[dir];
      const pc = wordCells(p);
      for (let j = 0; j < pc.length && !done; j++) {
        for (let i = 0; i < chars.length && !done; i++) {
          if (chars[i] !== p.answer[j]) continue;
          const r = pc[j][0] - dr * i, c = pc[j][1] - dc * i;
          if (fits(chars, r, c, dir)) { place(w, chars, r, c, dir); done = true; }
        }
      }
      if (done) break;
    }
    if (!done) return null;
  }

  const keys = [...cell.keys()].map(k => k.split(',').map(Number));
  const r0 = Math.min(...keys.map(k => k[0])), c0 = Math.min(...keys.map(k => k[1]));
  const rows = Math.max(...keys.map(k => k[0])) - r0 + 1, cols = Math.max(...keys.map(k => k[1])) - c0 + 1;
  if (rows > MAX || cols > MAX) return null;
  const cells = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const [k, v] of cell) { const [r, c] = k.split(',').map(Number); cells[r - r0][c - c0] = v.ch; }
  const out = placed.map(p => ({ ...p, row: p.row - r0, col: p.col - c0, no: 0 }));
  for (const dir of ['across', 'down']) {
    out.filter(w => w.dir === dir).sort((a, b) => a.row - b.row || a.col - b.col).forEach((w, i) => { w.no = i + 1; });
  }
  return { rows, cols, cells, words: out };
}

// 열쇠 목록 차례: 그 방향 낱말의 번호(no) 차례대로 L.words의 번호(k)
export const clueOrder = (L, dir) => L.words.map((w, k) => k).filter(k => L.words[k].dir === dir).sort((a, b) => L.words[a].no - L.words[b].no);

// 낱말마다, 그 낱말 칸이 모두 정답 글자면 true
export const checkCrossword = (L, grid) => L.words.map(w => wordCells(w).every(([r, c]) => grid[r]?.[c] === L.cells[r][c]));

// k번째 낱말 칸을 정답으로 채운 새 grid
export function revealWord(L, grid, k) {
  const g = grid.map(row => [...row]);
  for (const [r, c] of wordCells(L.words[k])) g[r][c] = L.cells[r][c];
  return g;
}

// 판에 있는 서로 다른 글자. 정답 차례가 드러나지 않게, 같은 입력이면 같은 결과로 섞는다.
export function syllableBank(L) {
  const set = [...new Set(L.cells.flat().filter(Boolean))];
  const key = s => (s.codePointAt(0) * 2654435761) % 4294967296;
  return set.sort((a, b) => key(a) - key(b));
}
