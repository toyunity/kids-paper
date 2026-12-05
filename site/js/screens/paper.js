// 신문 화면: 앞면(읽기) → 뒷면(퀴즈, 활동) → 다 했어요. ?only=trace면 오늘의 단어 따라 쓰기만.
import { issueFor, levelView } from '../logic/content.js';
import { gradeQuiz, highlightSegments, evidenceIndex, mediaName } from '../logic/paper.js';
import { doneTask } from '../logic/stamps.js';
import { weekday } from '../logic/dates.js';
import { LEVEL_LABEL } from '../logic/state.js';
import { putMedia } from '../store.js';
import { enqueueDay, enqueueMedia } from '../sync.js';
import { esc } from '../ui/dom.js';
import { speak, stopSpeak, koreanVoice, splitSentences, mountVideo, youtubeId } from '../ui/media.js';
import { renderActivity, recorderField } from '../ui/activities.js';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const CIRCLE = '<svg class="circle" width="56" height="50" viewBox="0 0 56 50" role="img" aria-label="맞았어요"><path d="M30 5 C12 3 4 16 6 28 C8 42 26 47 40 41 C52 35 53 18 44 10 C38 5 30 4 24 6" fill="none" stroke="#D93A2B" stroke-width="3.5" stroke-linecap="round"/></svg>';

async function getJson(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}
async function loadIssue(date) {
  const hit = issueFor(date, await getJson('content/index.json'));
  return hit && getJson(hit.path);
}

// 미디어 저장 → 할 일 완료 기록 → 올리기 대기 → 홈
async function complete(ctx, date, taskId, data, media) {
  const kid = ctx.kid.id;
  let st = ctx.state;
  for (const m of media) {
    const key = await putMedia(kid, date, m.name, m.blob);
    st = enqueueMedia(st, kid, date, m.name, m.blob.type, key);
  }
  st = { ...st, records: { ...st.records, [kid]: doneTask(st.records[kid], date, taskId, data, new Date().toISOString()) } };
  st = enqueueDay(st, kid, date);
  return ctx.save(st);
}

function wireDone(wrap, ctx, check, run) {
  const btn = wrap.querySelector('#done'), msg = wrap.querySelector('#msg');
  btn.onclick = async () => {
    const problem = check();
    if (problem) { msg.textContent = problem.text; wrap.querySelector(problem.at)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    btn.disabled = true; msg.textContent = '저장하고 있어요…';
    try {
      if (await run()) return ctx.go('#/');
    } catch (e) { console.error(e); }
    btn.disabled = false; msg.textContent = '저장하지 못했어요. 부모님께 알려 주세요.';
  };
}

export async function render(el, ctx) {
  const date = ctx.params.date, wrap = document.createElement('div');
  wrap.innerHTML = '<header class="topbar"><button id="home">홈으로</button></header><div class="page"><p>신문을 가져오고 있어요…</p></div>';
  el.replaceChildren(wrap);
  wrap.querySelector('#home').onclick = () => ctx.go('#/');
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
    const r = await act.collect(n => `media/${ctx.kid.id}/${date}/${n}`);
    return complete(ctx, date, 'trace', { answers: [r.answer] }, r.media);
  });
}

function renderPaper(wrap, ctx, v, issue, date) {
  const kid = ctx.kid, level = kid.level, easy = level !== 'grade3';
  const sentences = [];
  const bodyHtml = v.body.split('\n').filter(p => p.trim()).map(p => `<p>${splitSentences(p).map(s => {
    const i = sentences.push(s) - 1;
    return `<span class="s" data-s="${i}">${highlightSegments(s, v.word.term).map(g => (g.word ? `<span class="term">${esc(g.text)}</span>` : esc(g.text))).join('')}</span>`;
  }).join(' ')}</p>`).join('');
  const vid = v.video && youtubeId(v.video);
  const say = t => `<button type="button" class="say" data-say="${esc(t)}" aria-label="읽어주기" hidden>🔊</button>`;
  const quizHtml = v.quiz.map((q, i) => `
    <div class="qi q-${q.type}" data-q="${i}">
      <div class="qn"><span class="j">${i + 1}</span></div>
      <p>${esc(q.q)} ${say(q.q)}</p>
      <div class="opts" data-group>${q.type === 'ox'
        ? '<button type="button" class="ox j" data-v="1" aria-pressed="false" aria-label="O">O</button><button type="button" class="ox j" data-v="0" aria-pressed="false" aria-label="X">X</button>'
        : q.options.map((o, j) => `<button type="button" class="${q.type === 'pick' ? 'emoji-btn' : 'opt'}" data-v="${j}" aria-pressed="false">${esc(o)}</button>`).join('')}</div>
      <div class="hint-box" hidden></div>
    </div>`).join('');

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
      </article>
      <aside class="side">
        <figure class="hero">${vid
          ? `<button type="button" class="thumb" id="play" aria-label="영상 보기"><img src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg" alt=""><span class="play" aria-hidden="true">▶</span></button><figcaption>영상이 끝나면 뒷면으로 넘어가요.</figcaption>`
          : `<div class="emoji-hero" aria-hidden="true">${esc(v.emoji)}</div>`}</figure>
        <section class="sheet word">
          <div class="row" style="justify-content:space-between"><h2>오늘의 단어</h2>${say(`${v.word.term}. ${v.word.meaning}`)}</div>
          <div class="word-term j">${esc(v.word.term)}</div>
          <p>${esc(v.word.meaning)}</p>
          <p class="small">예) ${esc(easy ? v.word.exampleEasy : v.word.example)}</p>
        </section>
        <div id="read-rec"></div>
        <button type="button" class="primary" data-go="back">뒷면으로 넘기기</button>
      </aside>
    </section>
    <section class="face back" data-side="back" hidden>
      <div class="col">
        <section class="sheet quiz"><h2>퀴즈</h2>${quizHtml}<button type="button" class="primary" id="grade" disabled>채점하기</button><p class="fb" id="score" aria-live="polite"></p></section>
        <section class="note talk"><h2>엄마 아빠와 이야기해요</h2>${issue.parentTalk.map(t => `<p>${esc(t)}</p>`).join('')}</section>
      </div>
      <div class="col">${v.activities.map((_, i) => `<section class="sheet act" data-act="${i}"></section>`).join('')}
        <div class="finish"><p class="fb" id="msg" aria-live="polite"></p><button type="button" class="stamp-btn" id="done">다 했어요</button></div>
      </div>
    </section>`;
  const $ = s => wrap.querySelector(s), $$ = s => [...wrap.querySelectorAll(s)];
  $('#home').onclick = () => ctx.go('#/');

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
  wrap.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) { stopReading(); speak([b.dataset.say]); } });
  addEventListener('hashchange', () => { stopSpeak(); video?.destroy(); }, { once: true });
  koreanVoice().then(voice => {
    if (!voice || !wrap.isConnected) return;
    $$('#speak, .say').forEach(b => { b.hidden = false; });
    if (level === 'preschool') readAll();   // 유아는 열면 바로 읽어 준다
  });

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

  // 퀴즈
  const answers = v.quiz.map(() => null);
  let graded = null;
  $('.quiz').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b || graded) return;
    const qi = b.closest('[data-q]'), i = Number(qi.dataset.q), q = v.quiz[i];
    qi.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    answers[i] = q.type === 'ox' ? b.dataset.v === '1' : Number(b.dataset.v);
    $('#grade').disabled = answers.some(a => a == null);
  });
  $('#grade').onclick = () => {
    graded = gradeQuiz(v.quiz, answers);
    $$('.quiz [data-v]').forEach(b => { b.disabled = true; });
    v.quiz.forEach((q, i) => {
      const qi = $(`[data-q="${i}"]`);
      if (!graded.wrong.includes(i)) return qi.querySelector('.qn').insertAdjacentHTML('beforeend', CIRCLE);
      qi.querySelector('[aria-pressed="true"]')?.classList.add('wrong');
      const hint = qi.querySelector('.hint-box');
      if (q.type === 'pick') {
        qi.querySelector(`[data-v="${q.answer}"]`).classList.add('right');
        return;
      }
      const at = evidenceIndex(sentences, q.evidence);
      if (at < 0) return;
      $(`.s[data-s="${at}"]`).classList.add('hint');
      hint.hidden = false;
      hint.innerHTML = `<span class="j">앞면에서 다시 찾아볼까요?</span>
        <span>근거 문장: ${highlightSegments(sentences[at], q.evidence).map(g => (g.word ? `<mark>${esc(g.text)}</mark>` : esc(g.text))).join('')}</span>
        <button type="button" data-face-go>앞면에서 보기</button>`;
      hint.querySelector('[data-face-go]').onclick = () => { flip('front'); $(`.s[data-s="${at}"]`).scrollIntoView({ block: 'center' }); };
    });
    $('#grade').hidden = true;
    $('#score').textContent = `${graded.total}문제 중 ${graded.correct}개 맞혔어요!`;
  };

  // 활동
  const acts = v.activities.map((a, i) => renderActivity($(`[data-act="${i}"]`), a, i, { input: kid.input }));

  wireDone(wrap, ctx, () => {
    if (!graded) return { text: '퀴즈를 먼저 채점해요.', at: '.quiz' };
    const miss = acts.findIndex(a => !a.filled());
    return miss >= 0 ? { text: '아직 안 한 칸이 있어요.', at: `[data-act="${miss}"]` } : null;
  }, async () => {
    const keyOf = n => `media/${kid.id}/${date}/${n}`;
    const results = [];
    for (const a of acts) results.push(await a.collect(keyOf));
    const media = results.flatMap(r => r.media);
    const data = { quiz: { correct: graded.correct, total: graded.total }, quizAnswers: answers, answers: results.map(r => r.answer) };
    if (readRec.blob) {
      const name = mediaName('read', null, null, readRec.blob.type);
      media.push({ name, blob: readRec.blob });
      data.read = keyOf(name);
    }
    return complete(ctx, date, 'paper', data, media);
  });
}
