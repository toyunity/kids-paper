// 앱 책장 읽기: 한 쪽씩 큰 글씨, 장 제목, 진행 막대, 앞·뒤(버튼·밀기·←/→), 쪽마다 읽어주기(유아는 저절로).
// 쪽을 펼칠 때마다 책갈피와 그날 읽은 쪽 범위를 남기고, 5쪽을 읽거나 끝까지 읽으면 '책 읽기'를 한 것으로 한다.
import { getJson } from '../logic/content.js';
import { flatPages, bookmarkOf, turnPage } from '../logic/library.js';
import { doneTask } from '../logic/stamps.js';
import { todayStr } from '../logic/dates.js';
import { esc, eul, photoHtml } from '../ui/dom.js';
import { speak, stopSpeak, wireSay } from '../ui/media.js';
import { sayBtn } from '../ui/quiz.js';
import { enqueueDay, enqueueState } from '../sync.js';

export async function render(el, ctx) {
  const { kid } = ctx, id = ctx.params.id, wrap = document.createElement('div');
  wrap.innerHTML = '<header class="topbar"><button id="shelf">책장으로</button><h1 style="font-size:26px" id="btitle">책</h1><span id="count" class="small"></span></header><div class="page book-page"><p>책을 펼치고 있어요…</p></div>';
  el.replaceChildren(wrap);
  const $ = s => wrap.querySelector(s);
  $('#shelf').onclick = () => { stopSpeak(); ctx.go('#/reading'); };
  let book;
  try { book = await getJson(`content/library/${encodeURIComponent(id)}.json`); } catch (e) { console.warn(e); }
  if (!wrap.isConnected) return;
  const pages = flatPages(book);
  if (!pages.length) return void ($('.page').innerHTML = '<p>책을 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  $('#btitle').textContent = book.title;

  const date = todayStr(), autoRead = kid.level === 'preschool';
  const mark = bookmarkOf(ctx.state.records[kid.id], book.id);
  let at = mark >= pages.length - 1 ? 0 : mark;   // 끝까지 읽은 책은 처음부터

  async function record(page) {
    const rec = ctx.state.records[kid.id];
    const r = turnPage(rec, date, book, page, new Date().toISOString());
    let kidRec = r.kidRec, st = ctx.state;
    const entry = kidRec.reading.find(x => x.date === date && x.library === book.id);
    if (r.done && !rec.days[date]?.tasks?.reading?.done) {
      kidRec = doneTask(kidRec, date, 'reading', { title: book.title, library: book.id, from: entry.from, to: entry.to, finished: entry.finished }, new Date().toISOString());
      st = enqueueDay(st, kid.id, date);
    }
    await ctx.save(enqueueState({ ...st, records: { ...st.records, [kid.id]: kidRec } }, kid.id));
  }

  function show(page) {
    stopSpeak();
    if (page >= pages.length) {   // 마지막 쪽 뒤
      $('#count').textContent = '';
      $('.page').innerHTML = `<section class="sheet stack book-end"><div class="emoji-hero" aria-hidden="true">🎉</div><h2>다 읽었어요!</h2><p>${esc(book.title)}${eul(book.title)} 끝까지 읽었어요.</p><button type="button" class="primary" id="to-shelf">책장으로</button></section>`;
      $('#to-shelf').onclick = () => ctx.go('#/reading');
      return;
    }
    at = page;
    const p = pages[page];
    $('#count').textContent = `${page + 1} / ${pages.length}`;
    $('.page').innerHTML = `
      <section class="sheet book-sheet">
        <div class="row" style="justify-content:space-between"><span class="tab">${esc(p.chapterTitle)}</span>${sayBtn(p.text)}</div>
        ${p.image ? `<figure class="hero">${photoHtml(p.image)}</figure>` : p.emoji ? `<div class="book-emoji" aria-hidden="true">${esc(p.emoji)}</div>` : ''}
        <p class="book-text j lv-${kid.level}">${esc(p.text)}</p>
      </section>
      <div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="${pages.length}" aria-valuenow="${page + 1}" aria-label="몇 쪽째"><i style="width:${((page + 1) / pages.length) * 100}%"></i></div>
      <div class="row book-nav"><button type="button" id="prev" ${page ? '' : 'disabled'}>◀ 앞</button><button type="button" class="primary" id="next">${page === pages.length - 1 ? '다 읽었어요' : '뒤 ▶'}</button></div>`;
    $('#prev').onclick = () => show(at - 1);
    $('#next').onclick = () => show(at + 1);
    wireSay($('.book-sheet')).then(v => { if (v && autoRead && wrap.isConnected) speak([p.text]); });
    record(page).catch(e => console.error(e));
  }

  // 밀기와 화살표 키
  let x0 = null;
  wrap.addEventListener('pointerdown', e => { x0 = e.clientX; });
  wrap.addEventListener('pointerup', e => {
    if (x0 == null || !$('.book-sheet')) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) show(dx < 0 ? at + 1 : Math.max(0, at - 1));
  });
  const onKey = e => {
    if (!wrap.isConnected) return document.removeEventListener('keydown', onKey);
    if (!$('.book-sheet')) return;
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft' && at > 0) show(at - 1);
  };
  document.addEventListener('keydown', onKey);
  show(at);
}
