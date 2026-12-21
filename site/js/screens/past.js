// 지난 신문·문제(2026-12-21 짧은 설계): 그제부터 4주 전까지, 진짜 신문이나 교과 문제가 있는 평일만.
// 신문은 읽기만(?view=1), 교과 문제는 연습(?practice=1) — 도장·할 일 기록·토요일 복습은 바뀌지 않는다.
import { pastDates } from '../logic/schedule.js';
import { loadIndex, getJson } from '../logic/content.js';
import { mondayOf, loadProblems, studyFor, SUBJECTS } from '../logic/study.js';
import { todayStr, weekday } from '../logic/dates.js';
import { esc } from '../ui/dom.js';

const DAY = '일월화수목금토';
const dateLabel = d => { const [, m, day] = d.split('-').map(Number); return `${m}월 ${day}일 ${DAY[weekday(d)]}요일`; };

export async function render(el, ctx) {
  const kid = ctx.kid, wrap = document.createElement('div');
  wrap.innerHTML = '<header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">지난 신문·문제</h1><span></span></header><div class="page"><p>지난 신문을 모으고 있어요…</p></div>';
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go('#/');
  const page = wrap.querySelector('.page');
  let rows;
  try {
    const index = await loadIndex(), dates = pastDates(todayStr());
    const probs = Object.fromEntries(await Promise.all([...new Set(dates.map(mondayOf))].map(async m => [m, await loadProblems(m)])));
    rows = (await Promise.all(dates.map(async d => {
      const title = index.issues.includes(d) ? (await getJson(`content/issues/${d}.json`)).title : null;
      const subjects = [...new Set((studyFor(probs[mondayOf(d)], kid.level, d) ?? []).map(q => q.subject))].sort((a, b) => SUBJECTS.indexOf(a) - SUBJECTS.indexOf(b));
      return { d, title, subjects };
    }))).filter(r => r.title || r.subjects.length);
  } catch (e) {
    console.error(e);
    return void (page.innerHTML = '<p>지난 신문을 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  }
  if (!wrap.isConnected) return;
  if (!rows.length) return void (page.innerHTML = '<p>아직 지난 신문이 없어요.</p>');
  page.innerHTML = `<p class="small">다시 읽고 풀어 봐요. 도장판에는 들어가지 않아요.</p>
    <section class="sheet stack past-list" style="max-width:900px">${rows.map(r => `<div class="row past-row"><span class="j past-date">${dateLabel(r.d)}</span>
      ${r.title ? `<a class="btn" href="#/paper/${r.d}?view=past">📰 ${esc(r.title)}</a>` : ''}
      ${r.subjects.map(s => `<a class="btn" href="#/study/${r.d}?s=${encodeURIComponent(s)}&practice=1">🧠 ${esc(s)}</a>`).join('')}</div>`).join('')}</section>`;
}
