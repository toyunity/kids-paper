// 신문 화면: 앞면(읽기) → 뒷면(퀴즈, 활동) → 다 했어요. ?only=trace면 오늘의 단어 따라 쓰기만.
import { loadIssue, levelView, hanjaOf, heroOf, getJson } from '../logic/content.js';
import { highlightSegments, evidenceIndex, mediaName } from '../logic/paper.js';
import { weekday } from '../logic/dates.js';
import { LEVEL_LABEL } from '../logic/state.js';
import { esc, photoHtml } from '../ui/dom.js';
import { speak, stopSpeak, splitSentences, mountVideo, wireSay } from '../ui/media.js';
import { renderActivity, recorderField } from '../ui/activities.js';
import { mountQuiz, sayBtn } from '../ui/quiz.js';
import { complete, wireDone } from '../ui/complete.js';
import { mediaKey } from '../store.js';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];

// 책 신문 끝 버튼: 앱 책장에 있는 책이면 바로 읽기 (책 읽기 할 일은 없앰, 재미 활동 스펙 3.2)
async function bookLink(el, id) {
  let b;
  try { b = (await getJson('content/books.json')).books.find(x => x.id === id); } catch (e) { console.warn(e); }
  if (!b?.library) return;
  el.innerHTML = `<a class="btn primary" href="#/book/${encodeURIComponent(b.library)}">📖 앱에서 읽기: ${esc(b.title)}</a>`;
}

// 지난 신문·문제에서 연 신문(?view=past)은 읽기만 하고 목록으로 돌아간다
const backOf = ctx => (ctx.params.view === 'past' ? ['#/past', '목록으로'] : ['#/', '홈으로']);

export async function render(el, ctx) {
  const date = ctx.params.date, wrap = document.createElement('div');
  wrap.innerHTML = '<header class="topbar"><button id="home">' + backOf(ctx)[1] + '</button></header><div class="page"><p>신문을 가져오고 있어요…</p></div>';
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go(backOf(ctx)[0]);
  let issue;
  try { issue = await loadIssue(date); } catch (e) { console.error(e); issue = undefined; }
  if (!wrap.isConnected) return;
  const page = wrap.querySelector('.page');
  if (issue === undefined) return void (page.innerHTML = '<p>신문을 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.</p>');
  if (!issue) return void (page.innerHTML = '<p>이날은 신문이 쉬어요.</p>');
  const v = levelView(issue, ctx.kid.level);
  (ctx.params.only === 'trace' ? renderTrace : renderPaper)(wrap, ctx, v, issue, date);
}

function renderTrace(wrap, ctx, v, issue, date) {
  wrap.innerHTML = `<header class="topbar"><button id="home">홈으로</button><h1 style="font-size:28px">따라 쓰기</h1><span></span></header>
    <div class="page trace-page"><section class="sheet"><div class="word-term j">${esc(v.word.term)}</div><p>${esc(v.word.meaning)}</p></section>
    <section class="sheet act" data-act="0"></section>
    <div class="finish"><p class="fb" id="msg" aria-live="polite"></p><button class="stamp-btn" id="done">다 했어요</button></div></div>`;
  wrap.querySelector('#home').onclick = () => ctx.go('#/');
  const act = renderActivity(wrap.querySelector('[data-act]'), { type: 'trace', text: v.word.term }, 0, { task: 'trace' });
  wireDone(wrap, ctx, () => (act.filled() ? null : { text: '글자를 따라 써 보세요.', at: '[data-act]' }), async () => {
    const r = await act.collect(n => mediaKey(ctx.kid.id, date, n));
    return complete(ctx, date, 'trace', { answers: [r.answer] }, r.media);
  });
}

function renderPaper(wrap, ctx, v, issue, date) {
  const kid = ctx.kid, level = kid.level, easy = level !== 'grade3';
  const hj = easy ? null : hanjaOf(issue.word);   // 한자 풀이는 3학년만 (2단계 4.11)
  const sentences = [];
  const bodyHtml = v.body.split('\n').filter(p => p.trim()).map(p => `<p>${splitSentences(p).map(s => {
    const i = sentences.push(s) - 1;
    return `<span class="s" data-s="${i}">${highlightSegments(s, v.word.term).map(g => (g.word ? `<span class="term">${esc(g.text)}</span>` : esc(g.text))).join('')}</span>`;
  }).join(' ')}</p>`).join('');
  const hero = heroOf(v);

  wrap.innerHTML = `
    <header class="topbar">
      <button id="home">홈으로</button>
      <div class="seg" role="group" aria-label="신문 면"><button type="button" data-face="front" aria-pressed="true">앞면 읽기</button><button type="button" data-face="back" aria-pressed="false">뒷면 활동</button></div>
      <div class="row"><span class="lvl">${LEVEL_LABEL[level]} 글</span><button type="button" id="speak" class="marker-btn" hidden>🔊 읽어주기</button></div>
    </header>
    <section class="face front" data-side="front">
      <article class="sheet article">
        <div class="tab">${DAY[weekday(date)]}요일 ${esc(v.section)}</div>
        <h1>${esc(v.emoji)} ${esc(v.title)}</h1>
        <div class="body">${bodyHtml}</div>
        <div id="book-link"></div>
      </article>
      <aside class="side">
        <figure class="hero">${hero.kind === 'video'
          ? `<button type="button" class="thumb" id="play" aria-label="영상 보기"><img src="https://i.ytimg.com/vi/${hero.id}/hqdefault.jpg" alt=""><span class="play" aria-hidden="true">▶</span></button><figcaption>영상이 끝나면 뒷면으로 넘어가요.</figcaption>`
          : hero.kind === 'image' ? photoHtml(hero)
          : `<div class="emoji-hero" aria-hidden="true">${esc(v.emoji)}</div>`}</figure>
        <section class="sheet word">
          <div class="row" style="justify-content:space-between"><h2>오늘의 단어</h2>${sayBtn(`${v.word.term}. ${v.word.meaning}`)}</div>
          <div class="word-term j">${esc(v.word.term)}${hj ? ` <span class="hanja">${esc(hj.text)}</span>` : ''}</div>
          ${hj ? `<p class="hanja-gloss">${esc(hj.gloss)}</p>` : ''}
          <p>${esc(v.word.meaning)}</p>
          <p class="small">예) ${esc(easy ? v.word.exampleEasy : v.word.example)}</p>
        </section>
        <div id="read-rec"></div>
        <button type="button" class="primary" data-go="back">뒷면으로 넘기기</button>
      </aside>
    </section>
    <section class="face back" data-side="back" hidden>
      <div class="col">
        <section class="sheet quiz"><h2>퀴즈</h2></section>
        <section class="note talk"><h2>엄마 아빠와 이야기해요</h2>${issue.parentTalk.map(t => `<p>${esc(t)}</p>`).join('')}</section>
      </div>
      <div class="col">${v.activities.map((_, i) => `<section class="sheet act" data-act="${i}"></section>`).join('')}
        <div class="finish"><p class="fb" id="msg" aria-live="polite"></p><button type="button" class="stamp-btn" id="done">다 했어요</button></div>
      </div>
    </section>`;
  const $ = s => wrap.querySelector(s), $$ = s => [...wrap.querySelectorAll(s)];
  $('#home').onclick = () => ctx.go(backOf(ctx)[0]);
  if (ctx.params.view === 'past') $('#home').textContent = '목록으로';
  if (v.section === '책' && v.book) bookLink($('#book-link'), v.book);

  // 앞면·뒷면 넘기기 (한 번 그린 것을 숨겼다 보였다 해서 쓴 내용이 남는다)
  function flip(face) {
    $$('[data-face]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.face === face)));
    $$('[data-side]').forEach(s => { s.hidden = s.dataset.side !== face; });
    window.scrollTo(0, 0);
  }
  $('.seg').onclick = e => { const b = e.target.closest('[data-face]'); if (b) flip(b.dataset.face); };
  $('[data-go]').onclick = () => flip('back');

  // 읽어주기
  const speakBtn = $('#speak');
  let speaking = false;
  const markSentence = i => $$('.s').forEach(s => s.classList.toggle('reading', s.dataset.s === String(i)));
  const stopReading = () => { stopSpeak(); speaking = false; markSentence(-1); speakBtn.textContent = '🔊 읽어주기'; };
  function readAll() {
    speaking = true; speakBtn.textContent = '■ 그만 읽기';
    speak(sentences, { onSentence: markSentence }).then(() => { if (speaking) stopReading(); });
  }
  speakBtn.onclick = () => (speaking ? stopReading() : readAll());
  addEventListener('hashchange', () => { stopSpeak(); video?.destroy(); }, { once: true });

  // 영상: 끝나면 플레이어를 없애고 뒷면으로
  let video = null;
  $('#play')?.addEventListener('click', () => {
    stopReading();
    const box = document.createElement('div');
    box.className = 'video-box';
    $('.hero').replaceChildren(box);
    video = mountVideo(box, v.video, { onEnded: () => { $('.hero').innerHTML = '<p class="small">영상을 다 봤어요.</p>'; flip('back'); } });
  });

  // 소리 내서 읽기 녹음
  const readRec = recorderField($('#read-rec'), { label: '🎙 소리 내서 읽기', maxMs: 240000, onDenied: () => { $('#read-rec').innerHTML = '<p class="small">마이크를 쓸 수 없어요.</p>'; } });

  // 퀴즈: 틀린 ox·choice는 근거 문장을, 틀린 pick은 정답을 보여 준다
  const quiz = mountQuiz($('.quiz'), v.quiz, { onWrong: (q, i, qi) => {
    if (q.type === 'pick') return qi.querySelector(`[data-v="${q.answer}"]`).classList.add('right');
    const at = evidenceIndex(sentences, q.evidence);
    if (at < 0) return;
    $(`.s[data-s="${at}"]`).classList.add('hint');
    const hint = qi.querySelector('.hint-box');
    hint.hidden = false;
    hint.innerHTML = `<span class="j">앞면에서 다시 찾아볼까요?</span>
      <span>근거 문장: ${highlightSegments(sentences[at], q.evidence).map(g => (g.word ? `<mark>${esc(g.text)}</mark>` : esc(g.text))).join('')}</span>
      <button type="button" data-face-go>앞면에서 보기</button>`;
    hint.querySelector('[data-face-go]').onclick = () => { flip('front'); $(`.s[data-s="${at}"]`).scrollIntoView({ block: 'center' }); };
  } });

  // 활동
  const acts = v.activities.map((a, i) => renderActivity($(`[data-act="${i}"]`), a, i, { input: kid.input, hanja: issue.word?.hanja }));
  wireSay(wrap, { before: stopReading }).then(voice => {
    if (!wrap.isConnected) return;
    if (!voice) return void speakBtn.insertAdjacentHTML('afterend', '<span class="small">이 기기에 한국어 읽어주기 음성이 없어요. 설정에서 한국어 음성을 받아 주세요.</span>');
    speakBtn.hidden = false;
    if (level === 'preschool') readAll();   // 유아는 열면 바로 읽어 준다
  });

  if (ctx.params.view) { $('.finish').hidden = true; $('#read-rec').hidden = true; }   // 부모님 미리보기: 기록하지 않음
  wireDone(wrap, ctx, () => {
    if (!quiz.result) return { text: '퀴즈를 먼저 채점해요.', at: '.quiz' };
    const miss = acts.findIndex(a => !a.filled());
    return miss >= 0 ? { text: '아직 안 한 칸이 있어요.', at: `[data-act="${miss}"]` } : null;
  }, async () => {
    const keyOf = n => mediaKey(kid.id, date, n);
    const results = [];
    for (const a of acts) results.push(await a.collect(keyOf));
    const media = results.flatMap(r => r.media);
    const { correct, total } = quiz.result;
    const data = { quiz: { correct, total }, quizAnswers: quiz.answers, answers: results.map(r => r.answer) };
    if (readRec.blob) {
      const name = mediaName('read', null, null, readRec.blob.type);
      media.push({ name, blob: readRec.blob });
      data.read = keyOf(name);
    }
    return complete(ctx, date, 'paper', data, media);
  });
}
