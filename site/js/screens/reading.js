// 독서 기록: 제목, 읽은 쪽 또는 다 읽었어요, 느낌(3학년은 한 줄 쓰기, 유아·1학년은 표지 사진과 표정 스티커)
import { addReading } from '../logic/extras.js';
import { booksFor, finishedTitles, loadBooks } from '../logic/books.js';
import { getJson } from '../logic/content.js';
import { todayStr } from '../logic/dates.js';
import { renderActivity } from '../ui/activities.js';
import { complete, wireDone } from '../ui/complete.js';
import { esc } from '../ui/dom.js';

const FACES = [['fun', '😊', '재미있었어요'], ['wow', '😮', '신기했어요'], ['meh', '😐', '그저 그랬어요']];

// 표지 사진은 긴 쪽 1024px JPEG로 줄여서 저장한다(드라이브로 보낼 크기)
async function shrink(file, max = 1024) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.7));
}

export function render(el, ctx) {
  const { kid } = ctx, young = kid.level !== 'grade3', date = ctx.params.date ?? todayStr();
  const past = ctx.state.records[kid.id].reading.slice(-8).reverse();
  el.innerHTML = `
    <header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">책 읽기</h1><span></span></header>
    <div class="page reading-page">
      <section class="sheet stack" id="shelf" style="max-width:none" hidden></section>
      <section class="sheet stack" id="book" style="max-width:none">
        <details class="recs" id="recs" hidden><summary>📚 추천 책에서 고르기</summary><ul class="rec-list"></ul></details>
        <label>책 제목 <input id="title" autocomplete="off" maxlength="60"></label>
        ${young ? '<div class="row"><label class="btn"><span>📷 표지 찍기</span><input type="file" id="cover" accept="image/*" capture="environment" hidden></label><img id="cover-img" class="cover" alt="책 표지" hidden></div>' : ''}
        <div class="row">
          <label>읽은 쪽 <input id="pages" type="number" inputmode="numeric" min="1" max="2000" style="width:130px"></label>
          <span class="choice"><input type="checkbox" id="finished"><label for="finished">다 읽었어요</label></span>
        </div>
      </section>
      ${young
        ? `<section class="sheet stack" id="feel" style="max-width:none"><h2>어땠어요?</h2><div class="choice faces">${FACES.map(([v, e, t]) => `<input type="radio" name="face" id="face-${v}" value="${v}"><label for="face-${v}"><span class="face-emoji" aria-hidden="true">${e}</span>${t}</label>`).join('')}</div></section>`
        : '<section class="sheet act" id="feel"></section>'}
      <div class="finish"><p class="fb" id="msg" aria-live="polite"></p><button type="button" class="stamp-btn" id="done">다 했어요</button></div>
      ${past.length ? `<section class="sheet stack" style="max-width:none"><h2>내가 읽은 책</h2><ul class="read-list">${past.map(r => `<li>${esc(r.title || '제목 없는 책')}${r.finished ? ' ✔ 다 읽음' : r.pages ? ` · ${r.pages}쪽` : ''} <span class="small">${esc(r.date)}</span></li>`).join('')}</ul></section>` : ''}
    </div>`;
  const $ = s => el.querySelector(s);
  $('#home').onclick = () => ctx.go('#/');
  getJson('content/library/index.json').then(({ books = [] }) => {   // 이어 읽기(읽다 만 책)와 앱 책장(그 학년 책)
    const box = $('#shelf'); if (!box) return;
    const marks = ctx.state.records[kid.id].bookmarks ?? {}, mine = books.filter(b => b.levels?.includes(kid.level));
    const going = books.filter(b => marks[b.id] && marks[b.id].page < b.pages - 1);
    const card = (b, sub) => `<a class="tile" href="#/book/${encodeURIComponent(b.id)}"><span class="ico" aria-hidden="true">${esc(b.emoji ?? '📖')}</span><span><span class="j tname">${esc(b.title)}</span><span class="tsub">${sub}</span></span></a>`;
    box.innerHTML = (going.length ? `<h2>이어 읽기</h2><div class="tiles">${going.map(b => card(b, `${marks[b.id].page + 1}쪽째부터 · 모두 ${b.pages}쪽`)).join('')}</div>` : '')
      + (mine.length ? `<h2>앱 책장</h2><div class="tiles">${mine.map(b => card(b, `${esc(b.author)} · ${b.pages}쪽`)).join('')}</div>` : '');
    box.hidden = !box.innerHTML;
  }, () => {});
  loadBooks().then(all => {   // 추천 책: 고르면 제목을 채운다. 교과서 책 표시, 다 읽은 책 ✔, 책장 책은 앱에서 읽기
    const box = $('#recs'); if (!box) return;
    const list = booksFor(all, kid.level), done = finishedTitles(ctx.state.records[kid.id]);
    box.querySelector('ul').innerHTML = list.map(b => `<li><button type="button" class="rec" data-title="${esc(b.title)}">${done.has(b.title) ? '✔ ' : ''}<span class="j">${esc(b.title)}</span> <span class="small">${esc(b.author)}</span>${b.textbook ? ' <span class="subj">교과서</span>' : ''}</button>${b.library ? `<a class="btn" href="#/book/${encodeURIComponent(b.library)}">📖 앱에서 읽기</a>` : ''}</li>`).join('');
    box.hidden = !list.length;
    const pre = all.find(b => b.id === ctx.params.book);
    if (pre && !$('#title').value) $('#title').value = pre.title;
  });
  $('#recs').addEventListener('click', e => { const b = e.target.closest('[data-title]'); if (b) { $('#title').value = b.dataset.title; $('#recs').open = false; } });
  const feel = young ? null : renderActivity($('#feel'), { type: 'write', prompt: '읽고 나서 한 줄 느낌을 써 보세요.' }, 0, { input: kid.input, task: 'reading' });
  let cover = null;
  $('#cover')?.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    cover = await shrink(f);
    Object.assign($('#cover-img'), { src: URL.createObjectURL(cover), hidden: false });
  });

  wireDone(el, ctx, () => {
    if (!$('#title').value.trim() && !cover) return { text: young ? '책 제목을 쓰거나 표지를 찍어요.' : '책 제목을 써요.', at: '#book' };
    if (!young && !$('#pages').value && !$('#finished').checked) return { text: '읽은 쪽을 쓰거나 "다 읽었어요"를 눌러요.', at: '#book' };
    if (young ? !el.querySelector('[name=face]:checked') : !feel.filled()) return { text: young ? '어땠는지 골라요.' : '한 줄 느낌을 써요.', at: '#feel' };
    return null;
  }, async () => {
    // ponytail: 하루 책 한 권 기준 — 같은 날 두 권을 적으면 표지·느낌 파일을 덮어씀. 여러 권이면 이름에 순번을 붙일 것
    const keyOf = n => `media/${kid.id}/${date}/${n}`, media = [];
    const entry = { date, title: $('#title').value.trim(), pages: Number($('#pages').value) || null, finished: $('#finished').checked };
    if (cover) { media.push({ name: 'reading-cover.jpg', blob: cover }); entry.cover = keyOf('reading-cover.jpg'); }
    if (young) entry.face = el.querySelector('[name=face]:checked').value;
    else { const r = await feel.collect(keyOf); entry.feeling = r.answer; media.push(...r.media); }
    const { kidRec, bonus } = addReading(ctx.state.records[kid.id], entry);
    entry.bonus = bonus;   // 부모님 확인 때 보너스 도장 후보
    return complete(ctx, date, 'reading', { title: entry.title, finished: entry.finished }, media, kidRec);
  });
}
