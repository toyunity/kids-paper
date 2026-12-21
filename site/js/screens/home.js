// 아이 홈: 오늘 신문, 오늘(과 어제 못 한) 할 일, 도장판과 다음 약속
import { dayTasks, openDates, bookPagesFor } from '../logic/schedule.js';
import { dayComplete, stampCount, nextReward, rewardsDue, doneTask } from '../logic/stamps.js';
import { issueFor, loadIndex, loadIssue, levelView, heroOf } from '../logic/content.js';
import { todayStr, weekday } from '../logic/dates.js';
import { mondayOf, loadProblems, studyFor, studyTasks } from '../logic/study.js';
import { loadLessonIndex, hasLessonOn, currentLesson } from '../logic/lessons.js';
import { splitSentences } from '../ui/media.js';
import { esc, photoHtml } from '../ui/dom.js';
import { enqueueDay } from '../sync.js';
import { worksheetOf, sheetsDone, LEVEL_NAME } from '../logic/worksheet.js';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const OWL = '<svg width="52" height="52" viewBox="0 0 48 48" aria-hidden="true"><path d="M8 15 L13 4 L19 12 Z" fill="#8A5A3C"/><path d="M40 15 L35 4 L29 12 Z" fill="#8A5A3C"/><ellipse cx="24" cy="27" rx="17" ry="18" fill="#8A5A3C"/><ellipse cx="24" cy="33" rx="10" ry="10.5" fill="#F3E2C7"/><circle cx="17" cy="20" r="7" fill="#fff"/><circle cx="31" cy="20" r="7" fill="#fff"/><circle cx="18" cy="21" r="3.3" fill="#1E2B4A"/><circle cx="30" cy="21" r="3.3" fill="#1E2B4A"/><path d="M21.5 26 L26.5 26 L24 30.5 Z" fill="#F08A24"/></svg>';
const LOCK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const CHECK = '<svg class="tick" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#D93A2B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="다 했어요"><path d="M4 13l5 5L20 6"/></svg>';
const STAMP = '<svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true"><circle cx="29" cy="29" r="26.5" fill="none" stroke="#D93A2B" stroke-width="3"/><circle cx="29" cy="29" r="22" fill="none" stroke="#D93A2B" stroke-width="1.2"/><text x="29" y="27" text-anchor="middle" font-family="Jua" font-size="15" fill="#D93A2B">참 잘</text><text x="29" y="41" text-anchor="middle" font-family="Jua" font-size="13" fill="#D93A2B">했어요</text></svg>';
const TASK = {
  paper: ['📰', '신문', '읽고 활동하기'], study: ['🧠', '교과 문제', '10문제'], lesson: ['📐', '수학 수업', ''], trace: ['✏️', '따라 쓰기', '오늘의 단어'],
  times: ['✖️', '구구단', '3분 도전'], muldiv: ['📒', '학습지', ''], calc: ['➕', '셈하기', '10문제'],
  review: ['📝', '복습 퀴즈', '이번 주 신문'],
};
const SUBJ_ICON = { 국어: '📘', 수학: '🔢', 과학: '🔬', 사회: '🌏' };   // 교과 문제 과목별 칸 (재미 활동 스펙 3.3)
const BOARD = 20;   // 도장판 한 장의 칸 수
// 동기화 점: 빨강=가족 코드 문제나 드라이브 복원 필요, 회색=올릴 것 남음, 초록=다 올림
const syncDot = st => (['bad-code', 'restore-first'].includes(st.sync?.status) ? ['bad', '부모님께 알려 주세요'] : st.queue.length ? ['wait', `올릴 것 ${st.queue.length}개`] : ['ok', '다 올렸어요']);
const dotHtml = st => { const [cls, label] = syncDot(st); return `<i class="${cls}" aria-hidden="true"></i><span class="${cls === 'bad' ? '' : 'sr-only'}">${label}</span>`; };

const dateLabel = d => { const [, m, day] = d.split('-').map(Number); return `${m}월 ${day}일 ${DAY[weekday(d)]}요일`; };
const SHEET = ['📒', '학습지', ''];   // 구몬 대신 학습지: 3학년 muldiv, 1학년 calc 자리 (그림 학습지 스펙 5.2)
const isSheet = (t, level) => t === 'muldiv' || (t === 'calc' && level === 'grade1');
const hrefOf = (t, d, today, level) => {
  const q = d === today ? '' : `?date=${d}`;
  if (isSheet(t, level)) return `#/worksheet/${d}`;
  if (t.startsWith('study:')) return `#/study/${d}?s=${encodeURIComponent(t.slice(6))}`;
  return { paper: `#/paper/${d}`, study: `#/study/${d}`, lesson: `#/lesson/${d}`, trace: `#/paper/${d}?only=trace`, review: `#/review/${d}` }[t] ?? `#/drill/${t}${q}`;
};

export async function render(el, ctx) {
  const { kid, state } = ctx, rec = state.records[kid.id], today = todayStr();
  const wrap = document.createElement('div');
  el.replaceChildren(wrap);
  const lessonsP = Object.values(kid.schedule).some(l => l?.includes('lesson')) ? loadLessonIndex() : null;   // 수업 목록(못 받으면 undefined)은 먼저 걸어 둔다
  let index = null;
  try { index = await loadIndex(); } catch (e) { console.warn(e); }   // 인터넷이 없으면 신문이 있다고 보고 할 일을 보여 준다
  const issues = {};
  for (const d of openDates(today)) {
    if (index && issueFor(d, index)) try { issues[d] = levelView(await loadIssue(d, index), kid.level); } catch (e) { console.warn(e); }
  }
  const probs = {};   // 교과 문제 파일(주마다 하나). 시간표에 study가 없는 아이는 가져오지 않는다.
  if (Object.values(kid.schedule).some(l => l?.includes('study'))) for (const m of new Set(openDates(today).map(mondayOf))) probs[m] = await loadProblems(m);
  const lessons = await lessonsP;
  if (!wrap.isConnected) return;

  // 마지막 수업을 통과한 날에도 이미 한 칸은 남긴다
  const hasLesson = d => hasLessonOn(lessons, rec) || !!rec.days[d]?.tasks?.lesson;
  const tasksOf = d => dayTasks(kid, d, !index || !!issueFor(d, index), studyTasks(probs[mondayOf(d)], kid.level, d, rec.days[d]), hasLesson(d));
  const stamped = d => rec.stamps.some(s => s.kind === 'day' && s.date === d);
  const isDone = (d, t) => !!rec.days[d]?.tasks?.[t]?.done;
  const [yesterday] = openDates(today);
  const showYesterday = !stamped(yesterday) && tasksOf(yesterday).some(t => t !== 'review' && !isDone(yesterday, t));

  function tile(d, t) {
    const done = isDone(d, t), redo = rec.days[d]?.redo?.includes(t);
    if (t.startsWith('book:')) {
      const book = kid.books.find(b => `book:${b.id}` === t);
      const p = rec.days[d]?.tasks?.[t]?.data ?? bookPagesFor(book, d);
      return `<div class="tile ${done ? 'done' : ''}"><span class="ico" aria-hidden="true">📘</span>
        <span><span class="j tname">${esc(book.title)}</span><span class="tsub">${p ? `${p.from}~${p.to}쪽` : ''}</span></span>
        ${done ? `<span class="tsub">부모님 확인 기다려요</span>${CHECK}` : `<button type="button" data-book="${esc(book.id)}" data-date="${d}">다 했어요</button>`}</div>`;
    }
    const subj = t.startsWith('study:') && t.slice(6);
    const [ico, name, sub] = subj ? [SUBJ_ICON[subj] ?? '🧠', esc(subj), ''] : isSheet(t, kid.level) ? SHEET : TASK[t];
    const n = (t === 'study' || subj) && studyFor(probs[mondayOf(d)], kid.level, d)?.filter(q => !subj || q.subject === subj).length;
    const what = t === 'paper' ? issues[d]?.title : t === 'trace' ? issues[d] && `'${issues[d].word.term}' 따라 쓰기`
      : n ? `${n}문제` : isSheet(t, kid.level) ? sheetSub(d) : t === 'lesson' ? (done ? rec.days[d].tasks.lesson.data?.title : currentLesson(lessons, rec)?.title) : null;
    return `<a class="tile ${done ? 'done' : ''}" href="${hrefOf(t, d, today, kid.level)}"><span class="ico" aria-hidden="true">${ico}</span>
      <span><span class="j tname">${name}</span><span class="tsub">${redo ? '한 번 더 해요' : esc(what ?? sub)}</span></span>${done && !redo ? CHECK : ''}</a>`;
  }
  function sheetSub(d) { const ws = worksheetOf(rec, kid.level); return `${LEVEL_NAME[ws.level]} · ${sheetsDone(rec, d)}/${ws.perDay}장`; }
  const tiles = d => tasksOf(d).map(t => tile(d, t)).join('');

  const todayTasks = tasksOf(today);
  const left = todayTasks.filter(t => t !== 'review' && !isDone(today, t)).length;
  const counted = todayTasks.filter(t => t !== 'review').length;
  const paper = todayTasks.includes('paper') && issues[today];
  const hero = paper && heroOf(paper);

  const count = stampCount(rec), page = Math.max(0, Math.floor((count - 1) / BOARD)), filled = count - page * BOARD;
  const due = rewardsDue(kid, count), next = nextReward(kid, count);
  const ready = openDates(today).find(d => !stamped(d) && tasksOf(d).length && dayComplete(rec.days[d], tasksOf(d)));

  wrap.innerHTML = `
    <header class="topbar">
      <div class="row">${OWL}<span class="j" style="font-size:32px">${esc(state.appName)}</span></div>
      <div class="j" style="font-size:26px">${dateLabel(today)}</div>
      <div class="row">
        <span class="sync-dot" id="sync" role="status">${dotHtml(ctx.state)}</span>
        <a class="btn kid-switch" href="#/kids"><span class="avatar j">${esc(kid.name[0])}</span><span class="j" style="font-size:22px">${esc(kid.name)}</span><span class="small">바꾸기</span></a>
        <a class="btn round" href="#/parent" aria-label="부모님 메뉴">${LOCK}</a>
      </div>
    </header>
    <div class="home">
      <div class="home-main">
        ${paper ? `
        <section class="sheet today-paper">
          <div class="tab">오늘의 ${esc(paper.section)}</div>
          <div class="stack" style="max-width:none">
            <h1>${esc(paper.title)}</h1>
            <p>${esc(splitSentences(paper.body)[0] ?? '')}</p>
            <div class="row"><a class="btn primary" href="#/paper/${today}">신문 펼치기</a><span class="small">읽고 나서 활동 ${paper.activities.length}개</span></div>
          </div>
          <figure class="hero">${hero.kind === 'video' ? `<img class="thumb-img" src="https://i.ytimg.com/vi/${hero.id}/hqdefault.jpg" alt=""><figcaption>뉴스 영상, 앱 안에서만 재생돼요</figcaption>` : hero.kind === 'image' ? photoHtml(hero) : `<div class="emoji-hero" aria-hidden="true">${esc(paper.emoji)}</div>`}</figure>
        </section>` : ''}
        ${showYesterday ? `<section class="tasks"><div class="row"><h2>어제 못 한 일</h2><span class="small">${dateLabel(yesterday)}</span></div><div class="tiles">${tiles(yesterday)}</div></section>` : ''}
        <section class="tasks">
          ${todayTasks.length
            ? `<div class="row"><h2>오늘 할 일</h2><span class="small">${counted}개 중 ${counted - left}개 했어요</span></div><div class="tiles">${tiles(today)}</div>`
            : '<h2>오늘은 쉬는 날이에요</h2><p>푹 쉬고 내일 또 만나요.</p>'}
        </section>
        <a class="btn past-link" href="#/past">📚 지난 신문·문제 다시 보기</a>
      </div>
      <aside class="sheet board">
        <div class="row" style="justify-content:space-between;align-items:flex-end"><h2>도장판</h2><span class="j count">${count}<span>개</span></span></div>
        <div class="cells">${Array.from({ length: BOARD }, (_, i) => `<div>${i < filled ? STAMP : ''}</div>`).join('')}</div>
        ${due.length ? `<div class="note"><span class="j" style="font-size:22px">🎁 ${esc(due[0].label)}!</span><span class="small">약속한 도장을 다 모았어요. 엄마 아빠께 말해요.</span></div>`
          : next ? `<div class="note"><span class="j" style="font-size:22px">${next.at - count}개 더 모으면 ${esc(next.label)}!</span><span class="small">${next.at}개 약속, 엄마 아빠가 정했어요</span></div>` : ''}
        ${ready ? `<a class="btn stamp-btn" href="#/parent?stamp=${ready}">도장 받으러 가기</a>`
          : `<button type="button" class="stamp-btn" disabled>${stamped(today) ? '오늘 도장 받았어요' : '할 일을 다 하면 도장을 받아요'}</button>`}
      </aside>
    </div>`;

  const onSync = () => { if (!wrap.isConnected) return removeEventListener('synced', onSync); wrap.querySelector('#sync').innerHTML = dotHtml(ctx.state); };
  addEventListener('synced', onSync);

  // 문제집: [다 했어요] → 부모님 확인 대기. 쪽수(doneTo)는 부모님이 확인할 때 반영한다.
  wrap.addEventListener('click', async e => {
    const b = e.target.closest('[data-book]'); if (!b) return;
    const d = b.dataset.date, book = kid.books.find(x => x.id === b.dataset.book), p = bookPagesFor(book, d);
    b.disabled = true;
    const kidRec = doneTask(ctx.state.records[kid.id], d, `book:${book.id}`, { book: book.id, ...p, confirmed: false }, new Date().toISOString());
    if (await ctx.save(enqueueDay({ ...ctx.state, records: { ...ctx.state.records, [kid.id]: kidRec } }, kid.id, d))) render(el, ctx);
    else b.disabled = false;
  });
}
