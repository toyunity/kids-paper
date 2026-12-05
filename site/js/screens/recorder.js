// 리코더: 음마다 운지 그림, 누르면 1초 소리. 5분 연습 타이머가 끝나면 완료.
import { NOTES, NOTE_LABEL, fingering, noteFreq } from '../logic/extras.js';
import { todayStr } from '../logic/dates.js';
import { complete } from '../ui/complete.js';

const PRACTICE_MS = 5 * 60 * 1000;

// 엄지 구멍(뒤)은 왼쪽 위에 따로, 앞 구멍 1~7은 세로로. 막는 구멍은 칠한다.
function diagram(holes) {
  const circle = (cx, cy, on) => `<circle cx="${cx}" cy="${cy}" r="9" fill="${on ? '#1E2B4A' : '#fff'}" stroke="#1E2B4A" stroke-width="2"/>`;
  return `<svg width="64" height="214" viewBox="0 0 64 214" aria-hidden="true"><rect x="27" y="2" width="22" height="210" rx="11" fill="#FFF3B8" stroke="#9CC0E6"/>
    ${circle(12, 18, holes[0])}${holes.slice(1).map((on, i) => circle(38, 24 + i * 26, on)).join('')}</svg>`;
}
const describe = holes => `엄지 ${holes[0] ? '막고' : '열고'}, 앞 구멍 ${holes.slice(1).map((on, i) => (on ? i + 1 : null)).filter(Boolean).join(' ') || '모두 열고'}${holes.slice(1).some(Boolean) ? '번 막기' : ''}`;

let audio;
function play(freq) {
  audio ??= new AudioContext();
  const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = 'sine'; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.3, t + 0.05);
  gain.gain.linearRampToValueAtTime(0, t + 1);
  osc.connect(gain).connect(audio.destination);
  osc.start(t); osc.stop(t + 1);
}
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function render(el, ctx) {
  const { kid } = ctx, system = kid.recorder ?? 'german', date = ctx.params.date ?? todayStr();
  const done = !!ctx.state.records[kid.id].days[date]?.tasks?.recorder?.done;
  el.innerHTML = `
    <header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">리코더</h1><span id="clock" class="j" style="font-size:30px;min-width:90px;text-align:right">${mmss(PRACTICE_MS)}</span></header>
    <div class="page">
      <p>${system === 'baroque' ? '바로크식' : '저먼식'} 운지예요. 음을 누르면 소리가 나요. 그림을 보고 따라 불어 보세요.</p>
      <div class="notes">${NOTES.map(n => { const h = fingering(n, system); return `<button type="button" class="note-btn" data-n="${n}" aria-label="${NOTE_LABEL[n]}: ${describe(h)}">${diagram(h)}<span class="j">${NOTE_LABEL[n]}</span></button>`; }).join('')}</div>
      <div class="finish"><p class="fb" id="msg" aria-live="polite">${done ? '오늘 연습은 다 했어요. 더 불어도 좋아요.' : ''}</p><button type="button" class="primary" id="start">5분 연습 시작</button></div>
    </div>`;
  const $ = s => el.querySelector(s);
  $('#home').onclick = () => ctx.go('#/');
  $('.notes').onclick = e => { const b = e.target.closest('[data-n]'); if (b) play(noteFreq(b.dataset.n)); };
  $('#start').onclick = () => {
    const end = Date.now() + PRACTICE_MS;
    $('#start').hidden = true;
    $('#msg').textContent = '연습하고 있어요. 시간이 끝나면 저절로 기록돼요.';
    const tick = setInterval(async () => {
      if (!$('#clock')?.isConnected) return clearInterval(tick);   // 화면을 떠나면 멈춤
      const left = end - Date.now();
      $('#clock').textContent = mmss(Math.max(0, left));
      if (left > 0) return;
      clearInterval(tick);
      const ok = await complete(ctx, date, 'recorder', { minutes: 5 });
      $('#msg').textContent = ok ? '5분 연습 끝! 잘했어요.' : '저장하지 못했어요. 부모님께 알려 주세요.';
    }, 250);
  };
}
