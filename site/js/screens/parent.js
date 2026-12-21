// 부모 모드 (PIN 4자리): 하루 확인과 도장, 리워드, 아이 설정, 책, 다음 주 신문, 기기·백업
import { checkPin, LEVELS, LEVEL_LABEL, setupFromLink, addKidToDevice, renameKid, removeFromDevice } from '../logic/state.js';
import { dayTasks } from '../logic/schedule.js';
import { loadProblems, studyTasks, isStudy, answerText } from '../logic/study.js';
import { loadLessonIndex, hasLessonOn, progressOf, lessonList, currentLesson, needsHelp, markPassed, setWordMode, targetUnit, wrongView } from '../logic/lessons.js';
import { booksFor, finishedTitles, loadBooks } from '../logic/books.js';
import { applyStamp, markRedo, weekComplete, addBonus, dayComplete, stampCount } from '../logic/stamps.js';
import { issueFor, loadIndex, loadIssue, levelView, getJson } from '../logic/content.js';
import { todayStr, weekday, addDays } from '../logic/dates.js';
import { exportBackup, importBackup } from '../logic/backup.js';
import { isMastered } from '../logic/drills.js';
import { G3_LEVELS, G1_LEVELS, LEVEL_NAME, worksheetOf, setWorksheet } from '../logic/worksheet.js';
import { getMedia } from '../store.js';
import { flushNow, enqueueState, enqueueDay, restoreFromDrive } from '../sync.js';
import { resetPenSeen } from '../ui/pad.js';
import { rewardEditor } from '../ui/rewards.js';
import { esc, eul } from '../ui/dom.js';
import { TITLE } from '../ui/activities.js';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const TABS = [['day', '하루 확인'], ['rewards', '리워드'], ['kids', '아이 설정'], ['books', '책'], ['next', '다음 주 신문'], ['device', '기기·백업']];
const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;   // 학습지 걸린 시간
const TASK_NAME = { paper: '신문', study: '교과 문제', lesson: '수학 수업', trace: '따라 쓰기', times: '구구단', muldiv: '학습지(연산)', calc: '셈하기', review: '복습 퀴즈' };
const OLD_NAME = { recorder: '리코더', reading: '책 읽기' };   // 없앤 할 일: 지난 기록에만 보인다
const INPUTS = [['pen', '펜'], ['keyboard', '글자'], ['voice', '말']];
const FACE = { fun: '😊 재미있었어요', wow: '😮 신기했어요', meh: '😐 그저 그랬어요' };
const STAMP = '<svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true"><circle cx="29" cy="29" r="26.5" fill="none" stroke="#D93A2B" stroke-width="3"/><circle cx="29" cy="29" r="22" fill="none" stroke="#D93A2B" stroke-width="1.2"/><text x="29" y="27" text-anchor="middle" font-family="Jua" font-size="15" fill="#D93A2B">참 잘</text><text x="29" y="41" text-anchor="middle" font-family="Jua" font-size="13" fill="#D93A2B">했어요</text></svg>';
const LINK_ERR = { 'bad-relay': '중계 주소가 https로 시작하지 않아요.', 'bad-family': '가족 이름 형식이 맞지 않아요.', 'short-code': '가족 코드가 너무 짧아요(12자 이상).', 'bad-link': '받은 설정 링크를 통째로 붙여 넣어 주세요.' };

// 부모 모드를 벗어나면 다시 잠근다. 5번 틀리면 30초 기다리기.
let unlocked = false, fails = 0, waitUntil = 0;
addEventListener('hashchange', () => { if (!location.hash.startsWith('#/parent')) { unlocked = false; view.date = null; } });   // 다음에 들어오면 오늘 날짜부터
const view = { tab: 'day', kidId: null, date: null, justStamped: false };
const dateLabel = d => { const [, m, day] = d.split('-').map(Number); return `${m}월 ${day}일 ${DAY[weekday(d)]}요일`; };
const myKids = ctx => ctx.state.kids.filter(k => ctx.state.deviceKids.includes(k.id));

export function render(el, ctx) {
  const kids = myKids(ctx);
  view.kidId = kids.some(k => k.id === view.kidId) ? view.kidId : (ctx.kid?.id ?? kids[0]?.id);
  if (ctx.params.stamp) Object.assign(view, { tab: 'day', date: ctx.params.stamp, kidId: ctx.kid?.id ?? view.kidId });
  view.date ??= todayStr();
  if (unlocked) return shell(el, ctx);
  el.innerHTML = `<header class="topbar parent"><h1 style="font-size:28px">부모님 확인</h1><a class="btn" href="#/">아이 화면으로</a></header>
    <div class="page"><form class="sheet stack" id="pin-form" style="max-width:420px">
      <label>도장 PIN 4자리 <input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" autofocus></label>
      <p class="err" id="err" aria-live="polite"></p><button class="primary">확인</button></form></div>`;
  el.querySelector('#pin-form').onsubmit = async e => {
    e.preventDefault();
    const err = el.querySelector('#err');
    if (Date.now() < waitUntil) return void (err.textContent = '잠시 뒤에 다시 넣어 주세요.');
    if (await checkPin(ctx.state, el.querySelector('#pin').value)) { unlocked = true; fails = 0; return shell(el, ctx); }
    if (++fails >= 5) { waitUntil = Date.now() + 30000; fails = 0; }
    err.textContent = 'PIN이 맞지 않아요.';
    el.querySelector('#pin').value = '';
  };
}

function shell(el, ctx) {
  const noRewards = myKids(ctx).filter(k => !k.rewards.length);
  el.innerHTML = `<header class="topbar parent"><h1 style="font-size:28px">부모님 확인</h1>
      <div class="seg dark" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${view.tab === id}">${label}</button>`).join('')}</div>
      <a class="btn" href="#/">아이 화면으로</a></header>
    ${noRewards.length ? `<div class="note row banner"><span style="flex:1">리워드를 정해 주세요: ${noRewards.map(k => esc(k.name)).join(', ')}</span><button type="button" data-tab="rewards">리워드 정하기</button></div>` : ''}
    <div class="page" id="tab"></div>`;
  el.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { view.tab = b.dataset.tab; shell(el, ctx); }; });
  const box = el.querySelector('#tab');
  ({ day: dayTab, rewards: rewardsTab, kids: kidsTab, books: booksTab, next: nextTab, device: deviceTab })[view.tab](box, ctx, () => shell(el, ctx));
}

const kidPicker = ctx => `<label>아이 <select id="kid">${myKids(ctx).map(k => `<option value="${esc(k.id)}" ${k.id === view.kidId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>`;
const onKid = (box, redraw) => { box.querySelector('#kid').onchange = e => { view.kidId = e.target.value; redraw(); }; };
const setKid = (ctx, kid) => ({ ...ctx.state, kids: ctx.state.kids.map(k => (k.id === kid.id ? kid : k)) });

// ---------- 하루 확인과 도장
function answerHtml(v) {
  if (v == null || v === '') return '<span class="small">없음</span>';
  if (Array.isArray(v)) return v.map(answerHtml).join(' ');
  if (typeof v === 'string' && v.startsWith('media/')) return `<span class="media" data-key="${esc(v)}"></span>`;
  return `<q>${esc(v)}</q>`;
}
function actAnswer(a, v) {
  switch (a.type) {
    case 'imagine': return a.items.map((it, j) => `<div>${esc(it)}: ${answerHtml(v?.[j])}</div>`).join('');
    case 'opinion': return `<div>${esc(a.sides[v?.side] ?? '')} — 왜냐하면 ${answerHtml(v?.why)}</div>`;
    case 'balance': return a.pairs.map((p, j) => `<q>${esc(p[v?.[j]] ?? '')}</q>`).join(' ');
    case 'pick': return esc(a.options[v] ?? '');
    case 'crossword': return a.words.map((w, j) => `<span>${v?.words?.[j]?.ok ? '✔' : '✗'} ${esc(w.answer)}${v?.words?.[j]?.revealed ? '(정답 봄)' : ''}</span>`).join(' ');
    case 'hanja': return `<div>${esc(a.char)} · 고른 말: ${(v?.picked ?? []).map(k => esc(a.words[k])).join(', ') || '없음'} · 정답: ${a.answer.map(k => esc(a.words[k])).join(', ')}${v?.ok ? ' ✔' : v?.revealed ? ' (정답 봄)' : ''}</div>`;
    default: return answerHtml(v);
  }
}
async function fillMedia(box) {
  for (const m of box.querySelectorAll('.media[data-key]')) {
    const blob = await getMedia(m.dataset.key);
    if (!blob) { m.textContent = '(파일 없음)'; continue; }
    const url = URL.createObjectURL(blob);
    m.innerHTML = blob.type.startsWith('image/') ? `<img src="${url}" alt="아이가 쓴 것" class="thumb-sm">` : `<audio controls src="${url}"></audio>`;
  }
}

async function dayTab(box, ctx, redraw) {
  const kid = ctx.state.kids.find(k => k.id === view.kidId), date = view.date;
  box.innerHTML = '<p>불러오고 있어요…</p>';
  let index = null, raw = null;
  try { index = await loadIndex(); if (issueFor(date, index)) raw = await loadIssue(date, index); } catch (e) { console.warn(e); }
  const [probs, lessons] = await Promise.all([loadProblems(date), loadLessonIndex()]);
  const issue = raw && levelView(raw, kid.level);
  if (!box.isConnected) return;
  const rec = ctx.state.records[kid.id], day = rec.days[date] ?? { tasks: {}, redo: [] };
  const tasks = dayTasks(kid, date, !index || !!issueFor(date, index), studyTasks(probs, kid.level, date, day), hasLessonOn(lessons, rec) || !!day.tasks.lesson);
  const stamped = rec.stamps.some(s => s.kind === 'day' && s.date === date);
  const ready = tasks.length > 0 && dayComplete(day, tasks);
  const count = stampCount(rec), page = Math.max(0, Math.floor((count - 1) / 20)), filled = count - page * 20;

  function result(t) {
    const r = day.tasks[t], d = r?.data ?? {};
    if (!r?.done) return { text: day.redo.includes(t) ? '다시 하는 중' : '아직 안 했어요', more: '' };
    if (t === 'paper') return { text: `퀴즈 ${d.quiz?.correct}/${d.quiz?.total}`, more: (issue?.activities ?? []).map((a, i) => `<div class="ans"><span class="small">${esc(a.prompt ?? a.q ?? TITLE[a.type] ?? a.type)}</span>${actAnswer(a, d.answers?.[i])}</div>`).join('') + (d.read ? `<div class="ans"><span class="small">소리 내서 읽기</span>${answerHtml(d.read)}</div>` : '') };
    if (t === 'trace') return { text: '', more: answerHtml(d.answers) };
    if (['times', 'muldiv', 'calc'].includes(t)) return { text: `${d.correct}/${d.total}개 맞힘`, more: (d.sheets ?? []).map((h, i) => `<div class="ans"><span class="small">학습지 ${i + 1}장 · ${esc(LEVEL_NAME[h.level] ?? h.level)}</span>처음 ${h.correct}/${h.total} · ${clock(h.ms)} · ${h.pass ? '통과' : '다시'}</div>`).join('') };
    if (isStudy(t)) return { text: `${d.correct}/${d.total}개 맞힘`, more: (d.wrong ?? []).map(q => `<div class="ans"><span class="small">${esc(q.subject)} · 틀린 문제</span>${esc(q.q)}<span>정답: ${esc(answerText(q))}</span><span class="small">풀이: ${esc(q.explain)}</span></div>`).join('') };
    if (t === 'lesson') return { text: `${esc(d.title)} · 혼자 풀기 ${d.practice?.correct}/${d.practice?.total} · 확인 ${d.check?.correct}/${d.check?.total} · ${d.passed ? '통과' : '한 번 더'}`, more:
      (d.wrong ?? []).map(wrongView).map(w => `<div class="ans"><span class="small">${w.where} · 틀린 문제</span>${esc(w.q)}<span>아이 답: ${esc(w.given) || '없음'} → 정답: ${esc(w.answer)}</span><span class="small">풀이: ${esc(w.explain)}</span></div>`).join('')
      + (d.write?.length ? `<div class="ans"><span class="small">직접 쓴 풀이</span>${answerHtml(d.write)}</div>` : '')
      + (d.typed ?? []).map(x => `<div class="ans"><span class="small">쓴 풀이 · ${{ worked: '같이 풀기', practice: '혼자 풀기', check: '확인' }[x.where] ?? ''} ${x.no + 1}번</span>${esc(x.text)}</div>`).join('') };
    if (t === 'recorder') return { text: `${d.minutes ?? 5}분 연습`, more: '' };
    if (t === 'review') return { text: `${d.correct}/${d.total}${d.perfect ? ' 만점 (보너스)' : ''}`, more: '' };
    if (t === 'reading') return { text: '', more: rec.reading.filter(x => x.date === date).map(x => `<div class="ans"><span class="j">${esc(x.title || '제목 없음')}</span> ${x.library ? `앱 책장 ${x.from}~${x.to}쪽 ` : ''}${x.finished ? '다 읽음' : x.pages ? `${x.pages}쪽` : ''}${x.bonus ? ' (보너스)' : ''} ${x.face ? FACE[x.face] : ''} ${x.cover ? answerHtml(x.cover) : ''} ${x.feeling ? answerHtml(x.feeling) : ''}</div>`).join('') };
    if (t.startsWith('book:')) { const b = kid.books.find(x => `book:${x.id}` === t); return { text: `${esc(b?.title ?? '')} ${d.from}~${d.to}쪽${d.confirmed ? ' (확인함)' : ''}`, more: '' }; }
    return { text: '', more: '' };
  }
  const name = t => (t.startsWith('book:') ? '문제집' : t.startsWith('study:') ? `${esc(t.slice(6))} 문제` : TASK_NAME[t] ?? OLD_NAME[t] ?? t);
  const extra = Object.keys(day.tasks).filter(t => !tasks.includes(t) && day.tasks[t]?.done);   // 그날 기록에만 있는 할 일(없앤 할 일 등): 보여 주기만

  box.innerHTML = `
    <div class="row">${kidPicker(ctx)}<label>날짜 <input type="date" id="date" value="${date}"></label><span class="j" style="font-size:22px">${esc(kid.name)}의 ${dateLabel(date)}</span></div>
    <div class="parent-day">
      <section class="sheet board">
        <div class="row" style="justify-content:space-between;align-items:flex-end"><h2>방학 도장판</h2><span class="j count">${count}<span>개째</span></span></div>
        <div class="cells">${Array.from({ length: 20 }, (_, i) => `<div>${i < filled ? `<span class="${view.justStamped && i === filled - 1 ? 'press' : ''}">${STAMP}</span>` : ''}</div>`).join('')}</div>
        <button type="button" class="stamp-btn" id="stamp" ${ready && !stamped ? '' : 'disabled'}>${stamped ? '도장 찍었어요' : ready ? '도장 쾅' : '아직 다 하지 않았어요'}</button>
        ${weekday(date) === 5 ? '<button type="button" class="marker-btn" data-go-tab="device">금요일이에요. 백업 보내기</button>' : ''}
      </section>
      <div class="col">
        <section class="sheet done-list"><h2>한 일</h2>
          ${tasks.length || extra.length ? [...tasks, ...extra].map(t => { const r = result(t), done = !!day.tasks[t]?.done; return `
            <div class="done-row"><span class="mark-cell" aria-hidden="true">${done ? '✔' : '○'}</span>
              <span><span class="j">${name(t)}</span> ${r.text}</span>
              ${done && t !== 'lesson' && tasks.includes(t) ? `<button type="button" data-redo="${esc(t)}">다시 해 볼까?</button>` : '<span></span>'}
              ${r.more ? `<div class="more">${r.more}</div>` : ''}</div>`; }).join('') : '<p>이날은 할 일이 없어요.</p>'}
        </section>
        ${issue ? `<section class="note talk"><h2>아이와 이야기해요</h2>${raw.parentTalk.map(t => `<p>${esc(t)}</p>`).join('')}</section>` : ''}
      </div>
    </div>`;
  view.justStamped = false;
  onKid(box, redraw);
  box.querySelector('#date').onchange = e => { if (e.target.value) { view.date = e.target.value; redraw(); } };
  box.querySelector('[data-go-tab]')?.addEventListener('click', () => { view.tab = 'device'; redraw(); });
  box.querySelectorAll('[data-redo]').forEach(b => {
    b.onclick = async () => {
      const kidRec = markRedo(ctx.state.records[kid.id], date, b.dataset.redo);
      await ctx.save(enqueueDay({ ...ctx.state, records: { ...ctx.state.records, [kid.id]: kidRec } }, kid.id, date));
      redraw();
    };
  });
  box.querySelector('#stamp').onclick = async () => {
    let kidRec = applyStamp(ctx.state.records[kid.id], date), kidObj = kid;
    // 문제집: 아이가 [다 했어요]한 쪽까지 진도를 올린다
    for (const [t, r] of Object.entries(kidRec.days[date]?.tasks ?? {})) {
      if (!t.startsWith('book:') || !r.done || r.data?.confirmed) continue;
      kidObj = { ...kidObj, books: kidObj.books.map(b => (b.id === r.data.book ? { ...b, doneTo: Math.max(b.doneTo ?? 0, r.data.to) } : b)) };
      const dayRec = kidRec.days[date];
      kidRec = { ...kidRec, days: { ...kidRec.days, [date]: { ...dayRec, tasks: { ...dayRec.tasks, [t]: { ...r, data: { ...r.data, confirmed: true } } } } } };
    }
    // 보너스: 한 주 신문 다 함, 다 읽은 책, 토요일 복습 만점
    if (weekday(date) === 5 && weekComplete(kidRec, date)) kidRec = addBonus(kidRec, date, `week:${date}`);
    kidRec.reading.forEach((x, i) => { if (x.date === date && x.bonus) kidRec = addBonus(kidRec, date, `book:${i}`); });
    if (weekday(date) === 6 && kidRec.days[date]?.tasks?.review?.data?.perfect) kidRec = addBonus(kidRec, date, `review:${date}`);
    let st = { ...setKid(ctx, kidObj), records: { ...ctx.state.records, [kid.id]: kidRec } };
    st = enqueueState(enqueueDay(st, kid.id, date), kid.id);
    if (!(await ctx.save(st))) return;
    view.justStamped = true;
    redraw();
    flushNow();   // 최신 상태에서 올리고, 올린 항목만 뺀다
  };
  fillMedia(box);
}

// ---------- 리워드
function rewardsTab(box, ctx) {
  box.innerHTML = myKids(ctx).map(k => `<section class="sheet stack" style="max-width:820px"><div class="row" style="justify-content:space-between"><h2>${esc(k.name)}의 리워드</h2><span class="small">지금 도장 ${stampCount(ctx.state.records[k.id])}개 · 엄마 아빠가 정해요</span></div><div data-rw="${esc(k.id)}"></div></section>`).join('');
  box.querySelectorAll('[data-rw]').forEach(b => rewardEditor(b, ctx, b.dataset.rw));
}

// ---------- 아이 설정
async function kidsTab(box, ctx, redraw) {
  const kid = ctx.state.kids.find(k => k.id === view.kidId);
  const radios = (name, list, cur) => `<div class="choice">${list.map(([v, l]) => `<input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${v === cur ? 'checked' : ''}><label for="${name}-${v}">${l}</label>`).join('')}</div>`;
  // 학습지 (그림 학습지 스펙 5.2): 지금 단계·하루 장수·최근 5장. 3학년·1학년만
  const lessonIndex = kid.level === 'grade3' ? await loadLessonIndex() : null;
  if (!box.isConnected) return;
  const drills = ctx.state.records[kid.id]?.drills ?? {};
  const stars = [2, 3, 4, 5, 6, 7, 8, 9].filter(d => isMastered(drills.times?.stats ?? {}, d)).length;
  const ws = ['grade3', 'grade1'].includes(kid.level) ? worksheetOf(ctx.state.records[kid.id], kid.level) : null;
  const drillHtml = !ws ? '' : `<h3>학습지</h3>
      <div class="row"><label>지금 단계 <select name="wsLevel">${(kid.level === 'grade1' ? G1_LEVELS : G3_LEVELS).map(l => `<option value="${l}" ${l === ws.level ? 'selected' : ''}>${LEVEL_NAME[l]}</option>`).join('')}</select></label>
        <label>하루 장수 <select name="wsPerDay">${[1, 2, 3].map(n => `<option value="${n}" ${n === ws.perDay ? 'selected' : ''}>${n}장</option>`).join('')}</select></label></div>
      <p class="small">한 장에서 9개 이상, 목표 시간 안에 3장 연속 풀면 다음 단계로 가요. 지금 연속 ${ws.streak}장.${kid.level === 'grade3' ? ` 구구단 별 ${stars}개.` : ''}</p>
      ${ws.history.length ? `<div class="table-wrap"><table class="sched"><thead><tr><th>날짜</th><th>단계</th><th>처음 맞은 수</th><th>걸린 시간</th><th>통과</th></tr></thead>
        <tbody>${ws.history.slice(-5).reverse().map(h => `<tr><td>${esc(h.date)}</td><td>${esc(LEVEL_NAME[h.level] ?? h.level)}</td><td>${h.correct}/${h.total}</td><td>${clock(h.ms)}</td><td>${h.pass ? '○' : '✕'}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  // 수학 수업 (3학년만): 지금 수업, 목표 진도, 도움 표시, 통과로 표시, 서술형 풀이 쓰기 방식
  const lessonHtml = () => {
    if (kid.level !== 'grade3') return '';
    const prog = progressOf(ctx.state.records[kid.id]), list = lessonList(lessonIndex), cur = currentLesson(lessonIndex, ctx.state.records[kid.id]);
    const head = '<h3>수학 수업</h3>';
    if (lessonIndex === undefined) return `${head}<p class="small">수업 목록을 가져오지 못했어요(인터넷 확인).</p>`;
    if (!list.length) return `${head}<p class="small">아직 수업이 없어요.</p>`;
    const inUnit = list.filter(l => cur && l.unit === cur.unit), target = targetUnit(lessonIndex, todayStr());
    const late = cur && target && lessonIndex.math3.findIndex(u => u.unit === cur.unit) < lessonIndex.math3.findIndex(u => u.unit === target.unit);
    return `${head}
      <p id="lesson-now">${cur ? `지금 수업: ${esc(cur.unitTitle)} ${inUnit.findIndex(l => l.id === cur.id) + 1}/${inUnit.length}: ${esc(cur.title)}` : '모든 수업을 마쳤어요'}
        ${cur && needsHelp(prog, cur.id) ? '<strong class="err">도움이 필요해요</strong>' : ''}</p>
      ${target ? `<p class="small">목표 진도: ${esc(target.title)} ${late ? '<span class="subj">목표보다 늦어요</span>' : ''}</p>` : ''}
      ${cur ? '<div class="row" id="pass-row"><button type="button" id="pass">통과로 표시</button></div>' : ''}
      <label>서술형 풀이 쓰기 <select name="wordMode">${[['frame', '빈칸 채우기'], ['write', '직접 쓰기']].map(([v, l]) => `<option value="${v}" ${v === prog.wordMode ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  };
  box.innerHTML = `<div class="row">${kidPicker(ctx)}</div>
    <section class="sheet stack" style="max-width:900px">
      <h3>이름</h3>
      <form class="row" id="rename"><input id="new-name" value="${esc(kid.name)}" maxlength="20" autocomplete="off" aria-label="새 이름"><button type="submit">이름 바꾸기</button></form>
      <p class="small">기록과 드라이브 폴더는 그대로예요. 화면에 보이는 이름만 바뀌어요.</p>
      <h3>수준</h3>${radios('level', LEVELS.map(l => [l, LEVEL_LABEL[l]]), kid.level)}
      <h3>쓰기 방법 (처음에 고를 것)</h3>${radios('input', INPUTS, kid.input)}
      ${drillHtml}
      <div class="stack" id="lesson-box">${lessonHtml()}</div>
      <h3>요일별 할 일</h3>
      <div class="table-wrap"><table class="sched"><thead><tr><th></th>${WEEK.map(d => `<th>${DAY[d]}</th>`).join('')}</tr></thead>
        <tbody>${Object.entries(TASK_NAME).map(([t, n]) => `<tr><th>${n}</th>${WEEK.map(d => `<td><input type="checkbox" data-t="${t}" data-d="${d}" aria-label="${DAY[d]}요일 ${n}" ${(kid.schedule[d] ?? []).includes(t) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="row"><button type="button" class="primary" id="save">저장</button><span class="small" id="msg" aria-live="polite"></span></div>
      <div class="row" id="remove-row">${myKids(ctx).length > 1 ? `<button type="button" id="remove">${esc(kid.name)}${eul(kid.name)} 이 기기에서 빼기</button>` : '<span class="small">아이가 한 명뿐이라 뺄 수 없어요.</span>'}</div>
    </section>
    <section class="sheet stack" style="max-width:900px">
      <h2>아이 추가</h2>
      <form class="stack" id="add-kid">
        <label>이름 <input id="add-name" maxlength="20" autocomplete="off"></label>
        ${radios('add-level', LEVELS.map(l => [l, LEVEL_LABEL[l]]), 'grade3')}
        <div class="row"><button type="submit" class="primary">아이 추가</button></div>
        <p class="small">예전에 이 기기에서 뺀 아이 이름을 다시 넣으면 기록이 그대로 돌아와요. 드라이브에 기록이 있으면 '기기·백업'에서 복원하라는 안내가 떠요.</p>
      </form>
    </section>
    <p class="err" id="kid-err" aria-live="polite"></p>`;
  onKid(box, redraw);
  const KID_ERR = { 'bad-name': '이름은 한글, 영문, 숫자로 20자까지 쓸 수 있어요.', 'on-device': '이 기기에 이미 있는 이름이에요.', last: '아이가 한 명뿐이라 뺄 수 없어요.' };
  const fail = r => { box.querySelector('#kid-err').textContent = KID_ERR[r.error]; };
  box.querySelector('#rename').onsubmit = async e => {
    e.preventDefault();
    const r = renameKid(ctx.state, kid.id, box.querySelector('#new-name').value.trim());
    if (!r.ok) return fail(r);
    await ctx.save(enqueueState(r.state, kid.id));
    redraw();
  };
  box.querySelector('#add-kid').onsubmit = async e => {
    e.preventDefault();
    const name = box.querySelector('#add-name').value.trim();
    const r = addKidToDevice(ctx.state, { name, level: box.querySelector('[name=add-level]:checked').value });
    if (!r.ok) return fail(r);
    await ctx.save(enqueueState(r.state, name));
    view.kidId = name;
    redraw();
    flushNow();
  };
  box.querySelector('#remove')?.addEventListener('click', () => {
    box.querySelector('#remove-row').innerHTML = `<span>${esc(kid.name)}${eul(kid.name)} 이 기기 목록에서 뺄까요? 기록은 지워지지 않아요. 다시 추가하면 돌아와요.</span>
      <button type="button" id="remove-yes">빼기</button><button type="button" id="remove-no">그만두기</button>`;
    box.querySelector('#remove-no').onclick = redraw;
    box.querySelector('#remove-yes').onclick = async () => {
      const r = removeFromDevice(ctx.state, kid.id);
      if (!r.ok) return fail(r);
      await ctx.save(r.state);
      if (localStorage.getItem('kid') === kid.id) localStorage.removeItem('kid');
      view.kidId = r.state.deviceKids[0];
      redraw();
    };
  });
  const wirePass = () => {
    const cur = currentLesson(lessonIndex, ctx.state.records[kid.id]);
    box.querySelector('#pass')?.addEventListener('click', () => {
      box.querySelector('#pass-row').innerHTML = `<span>지금 수업을 통과로 할까요?</span><button type="button" id="pass-yes">통과</button><button type="button" id="pass-no">그만두기</button>`;
      box.querySelector('#pass-no').onclick = () => { box.querySelector('#lesson-box').innerHTML = lessonHtml(); wirePass(); };
      box.querySelector('#pass-yes').onclick = async () => {
        const rec = ctx.state.records[kid.id];
        if (!(await ctx.save(enqueueState({ ...ctx.state, records: { ...ctx.state.records, [kid.id]: markPassed(rec, cur.id) } }, kid.id)))) return;
        box.querySelector('#lesson-box').innerHTML = lessonHtml(); wirePass();
      };
    });
  };
  wirePass();
  box.querySelector('#save').onclick = async () => {
    const val = n => box.querySelector(`[name=${n}]:checked`).value;
    const schedule = Object.fromEntries(WEEK.map(d => [d, Object.keys(TASK_NAME).filter(t => box.querySelector(`[data-t="${t}"][data-d="${d}"]`).checked)]));
    const next = { ...kid, level: val('level'), input: val('input'), schedule };
    const rec = ctx.state.records[kid.id], wl = box.querySelector('[name=wsLevel]')?.value;
    const nextWs = wl && setWorksheet(worksheetOf(rec, kid.level), { level: wl, perDay: Number(box.querySelector('[name=wsPerDay]').value) });   // 같은 단계면 연속 통과 수를 그대로 둔다
    const mode = box.querySelector('[name=wordMode]')?.value;
    const nextRec = mode && mode !== progressOf(rec).wordMode ? setWordMode(rec, mode) : rec;   // 바뀐 것만
    const st = setKid(ctx, next);
    const merged = nextWs ? { ...nextRec, worksheet: nextWs } : nextRec;
    await ctx.save(enqueueState(merged === rec ? st : { ...st, records: { ...st.records, [kid.id]: merged } }, kid.id));
    box.querySelector('#msg').textContent = '저장했어요.';
  };
}

// ---------- 책 (문제집 진도)
function booksTab(box, ctx, redraw) {
  const kid = ctx.state.kids.find(k => k.id === view.kidId);
  const bookHtml = b => `<fieldset class="book-edit" data-id="${esc(b.id)}">
      <label>제목 <input name="title" value="${esc(b.title)}" maxlength="30"></label>
      <div class="row"><label>시작 쪽 <input name="from" type="number" inputmode="numeric" min="1" value="${b.from ?? ''}"></label><label>끝 쪽 <input name="to" type="number" inputmode="numeric" min="1" value="${b.to ?? ''}"></label>
        <span class="small">지금 ${b.doneTo ? `${b.doneTo}쪽까지 확인함` : '시작 전'}</span></div>
      <div class="row"><label>시작일 <input name="start" type="date" value="${b.start ?? ''}"></label><label>종료일 <input name="end" type="date" value="${b.end ?? ''}"></label></div>
      <div class="row days">${WEEK.map(d => `<label class="day-chk"><input type="checkbox" name="wd" value="${d}" ${b.weekdays.includes(d) ? 'checked' : ''}>${DAY[d]}</label>`).join('')}</div>
      <button type="button" data-remove>이 책 빼기</button></fieldset>`;
  box.innerHTML = `<div class="row">${kidPicker(ctx)}</div>
    <section class="sheet stack" style="max-width:900px"><h2>${esc(kid.name)}의 문제집</h2>
      <p class="small">쪽 범위와 기간을 넣으면 요일마다 할 분량이 나와요. 아이가 [다 했어요]를 누른 쪽은 도장을 찍을 때 반영돼요.</p>
      <div id="books">${kid.books.map(bookHtml).join('')}</div>
      <div class="row"><button type="button" id="add">책 추가</button><button type="button" class="primary" id="save">저장</button><span class="err" id="msg" aria-live="polite"></span></div>
    </section>
    <section class="sheet stack" id="recs" style="max-width:900px"><h2>추천 도서</h2><p class="small">불러오고 있어요…</p></section>`;
  loadBooks().then(all => {   // 그 학년 추천 도서: 다 읽은 책 ✔, 교과서 표시, 줄거리와 이야기 나눌 질문
    const sec = box.querySelector('#recs'); if (!sec) return;
    const list = booksFor(all, kid.level), done = finishedTitles(ctx.state.records[kid.id]);
    sec.innerHTML = `<h2>추천 도서 <span class="small">${list.length}권 · 다 읽은 책 ${list.filter(b => done.has(b.title)).length}권</span></h2>` + (list.length
      ? list.map(b => `<div class="rec-row"><div>${done.has(b.title) ? '✔ ' : ''}<span class="j">${esc(b.title)}</span> <span class="small">${esc(b.author)} · ${esc(b.kind)}</span>${b.textbook ? ` <span class="subj">교과서 ${esc(b.textbook)}</span>` : ''}${b.library ? ' <span class="subj">앱 책장</span>' : ''}</div><p class="small">${esc(b.summary)}</p><p class="small">이야기 나눌 질문: ${b.questions.map(esc).join(' / ')}</p></div>`).join('')
      : '<p class="small">추천 도서 목록을 가져오지 못했어요.</p>');
  });
  onKid(box, redraw);
  box.querySelector('#add').onclick = () => box.querySelector('#books').insertAdjacentHTML('beforeend', bookHtml({ id: 'b' + Date.now().toString(36), title: '', weekdays: [1, 2, 3, 4, 5] }));
  box.querySelector('#books').onclick = e => { if (e.target.closest('[data-remove]')) e.target.closest('fieldset').remove(); };
  box.querySelector('#save').onclick = async () => {
    const msg = box.querySelector('#msg'), books = [];
    for (const f of box.querySelectorAll('.book-edit')) {
      const v = n => f.querySelector(`[name=${n}]`).value.trim(), num = n => (v(n) ? Number(v(n)) : null);
      const old = kid.books.find(b => b.id === f.dataset.id) ?? {};
      const b = { ...old, id: f.dataset.id, title: v('title'), from: num('from'), to: num('to'), start: v('start') || null, end: v('end') || null,
        weekdays: [...f.querySelectorAll('[name=wd]:checked')].map(c => Number(c.value)) };
      if (!b.title) return void (msg.textContent = '책 제목을 써 주세요.');
      if ((b.from != null || b.to != null) && !(Number.isInteger(b.from) && Number.isInteger(b.to) && b.from >= 1 && b.from <= b.to)) return void (msg.textContent = `${b.title}: 쪽 범위를 확인해 주세요.`);
      if (b.start && b.end && b.start > b.end) return void (msg.textContent = `${b.title}: 종료일이 시작일보다 빨라요.`);
      books.push(b);
    }
    await ctx.save(enqueueState(setKid(ctx, { ...kid, books }), kid.id));
    msg.textContent = '저장했어요.';
  };
}

// ---------- 다음 주 신문 미리보기
async function nextTab(box) {
  box.innerHTML = '<p>불러오고 있어요…</p>';
  const today = todayStr(), days = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1));
  let index, rows;
  try {
    index = await loadIndex();
    rows = await Promise.all(days.map(async d => { const hit = issueFor(d, index); return { d, hit, title: hit && (await getJson(hit.path)).title }; }));
  } catch (e) { console.error(e); return void (box.innerHTML = '<p>신문 목록을 가져오지 못했어요.</p>'); }
  const mon = addDays(today, (8 - weekday(today)) % 7 || 7);
  const missing = [0, 1, 2, 3, 4].map(i => addDays(mon, i)).filter(d => !index.issues.includes(d));
  box.innerHTML = `${missing.length ? `<div class="note"><span class="j">다음 주 신문 준비 안 됨 (비축 주제로 대신함)</span><p class="small">${missing.map(dateLabel).join(', ')}</p></div>` : ''}
    <section class="sheet stack" style="max-width:820px"><h2>앞으로 7일</h2>
      ${rows.map(r => `<div class="row next-row"><span class="j" style="min-width:150px">${dateLabel(r.d)}</span>${r.hit ? `<a href="#/paper/${r.d}?view=1">${esc(r.title)}</a>${r.hit.path.includes('/spares/') ? '<span class="small">비축 주제</span>' : ''}` : `<span class="small">${weekday(r.d) % 6 ? '신문 없음 (비축 주제도 없음)' : '쉬는 날'}</span>`}</div>`).join('')}
    </section>`;
}

// ---------- 기기·백업
function deviceTab(box, ctx, redraw) {
  const st = ctx.state;
  box.innerHTML = `
    <section class="sheet stack" style="max-width:820px"><h2>백업</h2>
      <p class="small">아이 기록과 설정을 파일 하나로 보내요. 가족 코드와 PIN은 들어가지 않아요. 금요일마다 보내 두면 좋아요.</p>
      <div class="row"><button type="button" class="primary" id="export">백업 보내기</button>
        <label class="btn">백업 가져오기<input type="file" id="import" accept="application/json,.json" hidden></label></div>
      <div id="import-confirm"></div>
      <p class="small" id="sync-line">드라이브에 올릴 것 ${st.queue.length}개 남음${st.sync?.at ? ` · 마지막 시도 ${new Date(st.sync.at).toLocaleString('ko-KR')}` : ''}${st.sync?.error ? ` · 오류: ${esc(st.sync.error)}` : ''}</p>
      <div class="row"><button type="button" id="flush">지금 올리기</button></div>
      <div class="row"><label>드라이브에서 복원할 아이 <select id="restore-kid">${myKids(ctx).map(k => `<option value="${esc(k.id)}">${esc(k.name)}</option>`).join('')}</select></label><button type="button" id="restore">드라이브에서 복원</button></div>
    </section>
    <section class="sheet stack" style="max-width:820px"><h2>기기</h2>
      <label>앱 이름 <input id="app-name" value="${esc(st.appName)}" maxlength="20"></label>
      <div class="row"><button type="button" id="save-name">이름 저장</button><button type="button" id="pen-reset">펜 감지 초기화</button></div>
      <p class="small">펜슬을 한 번 쓰면 손가락 그리기가 꺼져요. 펜슬 없이 쓰려면 초기화하세요.</p>
      <label>가족 설정 링크 다시 넣기 <input id="link" placeholder="https://…#/setup?relay=…" autocomplete="off"></label>
      <div><button type="button" id="relink">가족 코드 바꾸기</button></div>
      <p class="err" id="msg" aria-live="polite"></p>
    </section>`;
  const $ = s => box.querySelector(s), say = t => { $('#msg').textContent = t; };
  $('#export').onclick = async () => {
    const file = new File([exportBackup(ctx.state)], `우리신문-백업-${todayStr()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file], title: file.name }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
  };
  $('#import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const r = importBackup(await f.text(), ctx.state);
    const c = $('#import-confirm');
    if (!r.ok) return void (c.innerHTML = `<p class="err">${r.error === 'bad-json' ? '백업 파일을 읽을 수 없어요.' : '이 앱의 백업 파일이 아니에요.'}</p>`);
    c.innerHTML = `<div class="note stack" style="max-width:none"><p>이 기기의 기록을 백업 파일 내용으로 바꿔요. 아이 ${r.state.kids.map(k => esc(k.name)).join(', ')}.</p>
      <div class="row"><button type="button" class="stamp-btn" id="do-import">바꾸기</button><button type="button" id="cancel-import">그만두기</button></div></div>`;
    $('#cancel-import').onclick = () => { c.innerHTML = ''; e.target.value = ''; };
    $('#do-import').onclick = async () => { if (await ctx.save(r.state)) { view.kidId = null; redraw(); } };
  };
  $('#flush').onclick = async () => { $('#flush').disabled = true; await flushNow(); redraw(); };
  $('#restore').onclick = async () => {
    const c = $('#import-confirm');
    let r;
    try { r = await restoreFromDrive(ctx.state, $('#restore-kid').value); } catch { r = { ok: false, error: 'offline' }; }
    if (!r.ok) return void (c.innerHTML = `<p class="err">드라이브에서 가져오지 못했어요 (${esc(r.error)}).</p>`);
    c.innerHTML = `<div class="note stack" style="max-width:none"><p>${esc(r.kid.name)}의 설정과 기록을 드라이브에 있는 내용으로 바꿔요. 이 기기의 다른 아이 기록은 그대로예요.</p>
      <div class="row"><button type="button" class="stamp-btn" id="do-import">바꾸기</button><button type="button" id="cancel-import">그만두기</button></div></div>`;
    $('#cancel-import').onclick = () => { c.innerHTML = ''; };
    $('#do-import').onclick = async () => { if (await ctx.save(r.state)) { view.kidId = null; redraw(); } };
  };
  $('#save-name').onclick = async () => {
    const name = $('#app-name').value.trim();
    if (!name) return say('앱 이름을 써 주세요.');
    await ctx.save({ ...ctx.state, appName: name }); say('저장했어요.');
  };
  $('#pen-reset').onclick = () => { resetPenSeen(); say('펜 감지를 초기화했어요.'); };
  $('#relink').onclick = async () => {
    const r = setupFromLink($('#link').value);
    if (!r.ok) return say(LINK_ERR[r.error]);
    await ctx.save({ ...ctx.state, family: r.family, sync: null }); $('#link').value = ''; say('가족 코드를 바꿨어요.');
    flushNow().then(redraw);
  };
}
