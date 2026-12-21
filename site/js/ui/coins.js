// 학습지 동전 그림(그림 학습지 스펙 5.2): 백·십·일 자리판에 100원·10원·1원 동전을 놓는다.
// 받아올림은 10개를 묶어 위 자리 동전 1개로, 받아내림은 위 자리 동전 1개를 아래 자리 10개로 바꿔 보여 준다.
// 문자열만 만든다(document를 쓰지 않음) — node 테스트에서 그대로 확인한다.
import { columnSteps } from './figs.js';

const LOOK = { 100: [22, '#E9ECEF', '#9AA3AD', 12], 10: [17, '#F2C38A', '#B9773A', 11], 1: [13, '#F7F7F7', '#B9C0C8', 10] };
const PLACE = [['h', 100, '백', '#F08A24', '#FFF1E2'], ['t', 10, '십', '#2F6FDB', '#E8F0FD'], ['o', 1, '일', '#2E9E48', '#E6F6EA']];
const UP = { o: '10개 → 10원 1개', t: '10원 10개 → 100원 1개' };

export function coinSvg(value, mark = false) {
  const [r, fill, edge, fs] = LOOK[value], d = r * 2 + 4, c = d / 2;
  return `<svg data-coin="${value}" width="${d}" height="${d}" viewBox="0 0 ${d} ${d}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="${fill}" stroke="${mark ? '#D93A2B' : edge}" stroke-width="${mark ? 3 : 2}"/>`
    + `<circle cx="${c}" cy="${c}" r="${r - 4}" fill="none" stroke="${edge}" stroke-width=".8"/><text x="${c}" y="${c + fs * 0.38}" text-anchor="middle" font-family="Jua" font-size="${fs}" fill="#444">${value}</text></svg>`;
}

const digit = (n, i) => Math.floor(n / 10 ** i) % 10;
const big = it => (it.op === '÷' ? it.answer.q : it.answer);

// 동전으로 그리기 어려운 문제: 답이 1000 이상, 두 자리를 곱함, 세 자리를 나눔
export const coinable = it => Math.max(it.a, it.b, big(it)) < 1000 && !(it.op === '×' && it.b >= 10) && !(it.op === '÷' && it.a >= 100);

const coins = (value, n, markFrom = n) => Array.from({ length: n }, (_, k) => coinSvg(value, k >= markFrom));

export function coinBoard(it, show) {
  const small = Math.max(it.a, it.b, big(it)) < 100;   // 1학년(두 자리까지): 십·일 두 칸, 동전을 크게
  const places = PLACE.slice(it.op === 'split' || it.op === 'make10' ? 2 : small ? 1 : 0);   // 가르기·10 만들기는 일의 자리만
  const idx = p => 2 - PLACE.findIndex(x => x[0] === p);                       // o 0, t 1, h 2
  const cells = fill => places.map(([p, v, , , bg]) => `<td data-place="${p}" style="background:${bg}">${fill(p, v, idx(p))}</td>`).join('');
  const row = (key, label, fill) => `<tr data-row="${key}"><th class="lab" scope="row">${label}</th>${cells(fill)}</tr>`;
  const digits = n => (p, v, i) => coins(v, digit(n, i)).join('');
  const rows = [];

  if (it.op === '+') {
    rows.push(row('a', it.a, digits(it.a)), row('b', `+${it.b}`, digits(it.b)));
    if (show === 'full') {
      const st = columnSteps(it.a, it.b, '+').places;
      rows.push(row('sum', '모으면', (p, v, i) => {
        const s = st[i] ?? { top: 0, bottom: 0, carryIn: 0, carryOut: 0 }, n = s.top + s.bottom + s.carryIn;
        const list = coins(v, n, s.carryIn ? n - 1 : n);   // 아래 자리에서 올라온 동전 1개는 빨간 테두리
        return s.carryOut ? `<span class="loop"><em>${UP[p]}</em>${list.slice(0, 10).join('')}</span>${list.slice(10).join('')}` : list.join('');
      }));
    }
  } else if (it.op === '-') {
    rows.push(row('a', it.a, digits(it.a)));
    if (show === 'full') {
      const st = columnSteps(it.a, it.b, '-').places;
      rows.push(row('swap', '바꾸면', (p, v, i) => {
        const s = st[i] ?? { topAfter: 0, bottom: 0, borrowOut: 0 };
        const list = coins(v, s.topAfter, s.borrowOut ? s.topAfter - 10 : s.topAfter);   // 위 자리에서 바꿔 온 10개
        const keep = s.topAfter - s.bottom;
        return list.slice(0, keep).join('') + (s.bottom ? `<span class="out">${list.slice(keep).join('')}</span>` : '');
      }));
    }
  } else if (it.op === '×') {
    for (let g = 0; g < it.b; g++) rows.push(row(`g${g}`, `묶음 ${g + 1}`, digits(it.a)));
    if (show === 'full') rows.push(row('sum', '모으면', digits(it.answer)));
  } else if (it.op === '÷') {
    rows.push(row('a', it.a, digits(it.a)));
    if (show === 'full') {
      for (let k = 0; k < it.b; k++) rows.push(row(`p${k}`, `접시 ${k + 1}`, digits(it.answer.q)));
      if (it.answer.r) rows.push(row('rest', '남은 것', digits(it.answer.r)));
    }
  } else {   // split(가르기)·make10(10 만들기): 1원 동전 a개
    rows.push(row('a', it.a, (p, v) => (p !== 'o' ? '' : it.op === 'split'
      ? coins(1, it.a).map((c, k) => (show === 'full' && k < it.b ? coinSvg(1, true) : c)).join('')
      : coins(1, it.a).join('') + (show === 'full' ? '<span class="empty"></span>'.repeat(10 - it.a) : ''))));
  }
  const head = places.map(([, v, name, color]) => `<th scope="col" style="background:${color}">${name}<small>${v}원</small></th>`).join('');
  return `<table class="coin-board${small && it.op !== '×' && it.op !== '÷' ? ' big' : ''}"><tr><th></th>${head}</tr>${rows.join('')}</table>`;
}
