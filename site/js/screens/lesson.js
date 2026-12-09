// 수학 수업(스펙 6.2): 알아보기 → 같이 풀기 → 혼자 풀기 5문제 → 확인 3문제 → 끝.
// 저장은 끝에서 한 번만 한다. 중간에 나가면(홈으로·뒤로) 아무것도 남지 않는다.
import { loadLessonIndex, loadLesson, currentLesson, progressOf, mustLearn, checkSetIndex, fadedSteps, finishLesson } from '../logic/lessons.js';
import { figHtml } from '../ui/figs.js';
import { mountItem } from '../ui/items.js';
import { speak, stopSpeak, splitSentences, spokenMath } from '../ui/media.js';
import { complete } from '../ui/complete.js';
import { esc } from '../ui/dom.js';
import { mediaKey } from '../store.js';
import { answerText } from '../logic/study.js';
import { enqueueState } from '../sync.js';

const PHASES = ['알아보기', '같이 풀기', '혼자 풀기', '확인'];
const ttsOn = () => localStorage.getItem('lesson-tts') !== 'off';
const read = text => speak(splitSentences(spokenMath(text)));
const score = rs => ({ correct: rs.filter(r => r.correct).length, total: rs.length });

// 확인 끝 한 줄: ○/✕, 문제와 답, 틀렸으면 풀이(서술형은 모범 풀이). 고르기·OX는 번호 대신 보기 글로.
function row(item, ok, given) {
  const pick = item.type === 'choice' || item.type === 'ox';
  const ans = item.type === 'word' ? `${item.answer}${item.unit}` : pick ? answerText(item) : item.answer;
  const q = item.type === 'word' ? `서술형: ${esc(item.text.slice(0, 12))}… 답 ${esc(ans)}`
    : `${esc(item.q ?? `${item.check.replace(/-/g, '−')} =`)} ${ok ? esc(ans) : `<s>${esc(pick ? answerText({ ...item, answer: given }) : given)}</s> → ${esc(ans)}`}`;
  return `<div class="row1"><span class="${ok ? 'o' : 'x'}" role="img" aria-label="${ok ? '맞음' : '틀림'}">${ok ? '○' : '✕'}</span><span>${q}</span>
    ${ok ? '' : `<div class="fix">${esc(item.type === 'word' ? item.model : item.explain)}</div>`}</div>`;
}
const missedRows = (wrong, where) => wrong.filter(w => w.where === where).map(w => row(w.item, false, w.given)).join('');
// 결과 화면(시안 '확인 끝'): 수업을 끝낼 때와, 다 한 날 칸을 다시 눌렀을 때 같이 쓴다
const resultHtml = (data, checkRows, note) => `<div class="page"><div class="sheet res">
    <h2>확인 ${data.check.total}문제 중 ${data.check.correct}개 맞혔어요</h2>
    ${checkRows}
    ${data.wrong.some(w => w.where === 'practice') ? `<h3>혼자 풀기에서 틀린 문제</h3>${missedRows(data.wrong, 'practice')}` : ''}
    <p class="note">${note}</p>
    <p class="err" id="msg" aria-live="polite" hidden></p>
    <div class="row"><button type="button" class="primary" id="back">홈으로</button><button type="button" id="retry" hidden>다시 저장</button></div>
  </div></div>`;

export async function render(el, ctx) {
  const kid = ctx.kid, date = ctx.params.date;
  el.innerHTML = `<header class="topbar lesson-top"><button type="button" id="home">홈으로</button><h1 id="title">수학 수업</h1>
      <div class="row"><div class="steps4" id="steps"></div><button type="button" class="say" id="tts"></button></div></header>
    <div id="main"><div class="page"><p>수업을 가져오고 있어요…</p></div></div><div id="again" hidden></div>`;
  const $ = s => el.querySelector(s), main = $('#main'), again = $('#again');
  const alive = () => main.isConnected;
  $('#home').onclick = () => ctx.go('#/');
  addEventListener('hashchange', stopSpeak, { once: true });   // 뒤로 가기로 나가도 읽기를 멈춘다

  // 읽어 주기 켜기/끄기: localStorage['lesson-tts']가 'off'면 끔
  let sayNow = null;
  const drawTts = () => { const on = ttsOn(); $('#tts').textContent = on ? '🔊' : '🔇'; $('#tts').setAttribute('aria-label', on ? '읽어 주기 끄기' : '읽어 주기 켜기'); };
  $('#tts').onclick = () => { localStorage.setItem('lesson-tts', ttsOn() ? 'off' : 'on'); drawTts(); if (ttsOn() && sayNow) read(sayNow); else stopSpeak(); };
  drawTts();
  const step = (k, i, n) => { $('#steps').innerHTML = PHASES.map((p, j) => `<span class="${j < k ? 'done' : j === k ? 'now' : ''}">${p}${j === k && n ? ` ${i}/${n}` : ''}</span>`).join(''); };
  step(0);
  const showResult = (data, checkRows, note) => {
    step(4);
    main.innerHTML = resultHtml(data, checkRows, note);
    scrollTo(0, 0);
    $('#back').onclick = () => ctx.go('#/');
  };

  // 이날 수업을 이미 했으면 새 수업을 열지 않고 그날 결과만 보여 준다(하루 한 수업, 기록을 덮어쓰지 않게).
  // 수업 칸에는 다시 하기가 없다(markRedo가 막음). 다시 하려면 확인 두 번째 문제 세트나 부모의 [통과로 표시].
  const saved = ctx.state.records[kid.id].days[date]?.tasks?.lesson;
  if (saved?.done) {
    $('#title').textContent = saved.data.title;
    return showResult(saved.data, missedRows(saved.data.wrong, 'check'), saved.data.passed ? '확인 3문제를 다 맞혔어요! 오늘 수업은 다 했어요.' : '이 수업은 다음에 한 번 더 해요.');
  }

  const index = await loadLessonIndex(), cur = currentLesson(index, ctx.state.records[kid.id]);
  let lesson = null;
  if (cur) try { lesson = await loadLesson(cur.id); } catch (e) { console.warn(e); }
  if (!alive()) return;
  if (!lesson) return void (main.innerHTML = `<div class="page"><p>${index === undefined || cur ? '수업을 가져오지 못했어요. 인터넷이 되는지 확인하고 다시 열어 주세요.' : '지금 할 수업이 없어요.'}</p></div>`);
  const id = lesson.id, prog = progressOf(ctx.state.records[kid.id]);
  $('#title').textContent = lesson.title;

  // 알아보기 카드: [다음]은 그 카드의 그림 단계(frames)를 먼저 하나씩 넘기고, 다 넘기면 다음 카드. 마지막에서 onEnd.
  function cards(box, { k, extra, onEnd }) {
    const pos = lesson.learn.flatMap((c, ci) => (c.fig?.frames ?? ['show']).map((_, fi) => [ci, fi]));
    let p = 0, shown = -1;
    const draw = () => {
      const [ci, fi] = pos[p], c = lesson.learn[ci];
      box.innerHTML = `<div class="page"><div class="sheet learn">${c.fig ? figHtml(c.fig, fi) : ''}
        <div class="say-row"><button type="button" class="say" data-read aria-label="다시 읽어 주기">🔊</button><p>${esc(c.say)}</p></div>
        <div class="lnav"><button type="button" data-back ${p ? '' : 'disabled'}>◀ 앞으로</button><span class="lesson-count">카드 ${ci + 1} / ${lesson.learn.length}</span>
          ${extra}<button type="button" class="primary" data-fwd>다음 ▶</button></div></div></div>`;
      if (k != null) step(k, ci + 1, lesson.learn.length);
      if (ci !== shown) { shown = ci; sayNow = c.say; if (ttsOn()) read(c.say); }
    };
    const end = () => { box.onclick = null; sayNow = null; stopSpeak(); onEnd(); };
    box.onclick = e => {
      const d = e.target.closest('button')?.dataset;
      if (!d) return;
      if ('fwd' in d) return p < pos.length - 1 ? (p++, draw()) : end();
      if ('back' in d && p) { p--; draw(); }
      if ('read' in d) read(lesson.learn[pos[p][0]].say);
      if ('skip' in d || 'close' in d) end();
    };
    draw();
    scrollTo(0, 0);
  }
  // [그림 다시 보기]: 문제는 그대로 두고(숨기기만) 알아보기 카드를 겹쳐 띄운다. [닫기]로 그 문제로 돌아온다.
  const learnAgain = () => {
    main.hidden = true; again.hidden = false;
    cards(again, { extra: '<button type="button" data-close>닫기</button>', onEnd: () => { again.hidden = true; again.replaceChildren(); main.hidden = false; } });
  };

  // 1. 알아보기: 한 번 해 봤고 두 번 연달아 못 넘은 게 아니면 건너뛸 수 있다
  await new Promise(res => cards(main, { k: 0, extra: mustLearn(prog, id) ? '' : '<button type="button" data-skip>그림 설명 건너뛰기</button>', onEnd: res }));

  // 2~4. 문제: 혼자 풀기·확인의 틀린 문제와 빈칸 풀이 결과(frameOk)를 모은다. 같이 풀기는 흐린 답·도움이 있어서 넣지 않는다.
  // 글자로 쓴 풀이(미디어 없이 글만 있는 given.write)는 맞힌 문제도 typed에 남긴다.
  const media = [], frames = [], wrong = [], typed = [];
  let no = 0;   // 문제마다 다른 번호: 직접 쓰기 그림 이름(lesson-a<번호>)이 겹치지 않게
  async function run(k, where, items, mode, label = () => '') {
    const rs = [];
    for (const [i, item] of items.entries()) {
      step(k, i + 1, items.length);
      const faded = mode === 'worked' ? fadedSteps(i, items.length, item.type === 'num' ? item.steps?.length ?? 1 : 1) : [];
      const done = mountItem(main, item, { mode, faded, wordMode: prog.wordMode, input: kid.input, index: no++, onLearn: learnAgain });
      main.querySelector('.sheet').insertAdjacentHTML('afterbegin', label(i, faded));
      scrollTo(0, 0);
      const r = await done;
      rs.push(r); media.push(...r.media);
      if (where && r.frameOk != null) frames.push(r.frameOk);
      if (where && !r.correct) wrong.push({ where, item, given: r.given });
      if (typeof r.given?.write === 'string' && !r.media.length) typed.push({ where: where ?? 'worked', no: i, text: r.given.write });
    }
    return rs;
  }
  await run(1, null, lesson.worked, 'worked', (i, f) => `<p class="lesson-count">예제 ${i + 1} / ${lesson.worked.length}${f.some(Boolean) ? ' · 흐린 글씨를 따라 써요' : ''}</p>`);
  const practice = await run(2, 'practice', lesson.practice, 'practice');
  const checkItems = lesson.check[checkSetIndex(prog, id)];
  const check = await run(3, 'check', checkItems, 'check', i => (i ? '' : '<p class="banner2">확인 문제는 한 번에 답해요. 셋 다 맞히면 다음 수업이 열려요.</p>'));
  if (!alive()) return;

  // 끝: 확인을 다 맞히면 통과. 통과하지 못해도 할 일은 한 것으로 친다.
  const passed = check.every(r => r.correct);
  const data = { lesson: id, title: lesson.title, passed, practice: score(practice), check: score(check), wrong, write: media.map(m => mediaKey(kid.id, date, m.name)), typed };
  const next = finishLesson(ctx.state.records[kid.id], id, { passed, frames });   // 한 번만 계산: [다시 저장]해도 tries가 두 번 늘지 않게
  showResult(data, checkItems.map((item, i) => row(item, check[i].correct, check[i].given)).join(''),
    passed ? `확인 3문제를 다 맞혔어요! ${currentLesson(index, next) ? '다음 수업이 열렸어요.' : '모든 수업을 마쳤어요!'}` : '이 수업은 다음에 한 번 더 해요.');
  const save = async () => {
    $('#retry').hidden = true;
    Object.assign($('#msg'), { textContent: '저장하고 있어요…', hidden: false });
    let ok = false;
    // 기록(수업 진도)과 할 일 완료를 한 번의 ctx.save로. 진도는 state.json에만 들어가서 state도 올린다.
    try { ok = await complete({ ...ctx, save: s => ctx.save(enqueueState(s, kid.id)) }, date, 'lesson', data, media, next); } catch (e) { console.error(e); }
    if (!alive()) return;
    Object.assign($('#msg'), { textContent: ok ? '' : '저장하지 못했어요. 부모님께 알려 주세요.', hidden: ok });
    $('#retry').hidden = ok;
  };
  $('#retry').onclick = save;
  save();
}
