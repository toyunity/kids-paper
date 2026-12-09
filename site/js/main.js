import { parseRoute } from './router.js';
import { loadState, saveState } from './store.js';
import { initSync, flushNow } from './sync.js';
import { screenFor } from './logic/state.js';

const el = document.getElementById('app');
const SCREENS = {
  setup: () => import('./screens/setup.js'),
  kids: () => import('./screens/kids.js'),
  drill: () => import('./screens/drill.js'),
  paper: () => import('./screens/paper.js'),
  home: () => import('./screens/home.js'),
  reading: () => import('./screens/reading.js'),
  recorder: () => import('./screens/recorder.js'),
  review: () => import('./screens/review.js'),
  study: () => import('./screens/study.js'),
  lesson: () => import('./screens/lesson.js'),
  book: () => import('./screens/book.js'),
  parent: () => import('./screens/parent.js'),
};

let state, ctx;
// 상태는 여기 하나. 화면과 동기화가 모두 이 함수로 저장한다.
const setState = s => { state = s; if (ctx) ctx.state = s; return saveState(s); };
const currentKid = () => localStorage.getItem('kid');

async function show() {
  const route = parseRoute(location.hash);
  const kid = state.kids.find(k => k.id === currentKid() && state.deviceKids.includes(k.id));
  const name = screenFor(state, route.name, !!kid);
  if (route.name === 'setup' && name === 'parent') history.replaceState(null, '', '#/parent');   // 링크의 가족 코드를 주소창에서 지운다
  ctx = {
    state, kid, params: route.params,
    save: setState,
    go: hash => (location.hash === hash ? show() : (location.hash = hash)),
    setKid: id => localStorage.setItem('kid', id),
  };
  el.replaceChildren();
  window.scrollTo(0, 0);
  const load = SCREENS[name];
  if (load) (await load()).render(el, ctx);
  else el.innerHTML = `<h1 class="screen-name">${name}</h1>`;
}

state = await loadState();
initSync({ get: () => state, save: setState });
addEventListener('hashchange', show);
show();
flushNow();   // 앱을 열 때, 인터넷이 다시 될 때 올린다
addEventListener('online', () => flushNow());
// 홈 화면 아이콘으로 다시 열면(iPad는 새로 띄우지 않고 이어서 보여 줌): 홈·아이 고르기 화면이면 새로고침해서
// 새 앱과 새 신문을 받는다. 다른 화면은 그리던 것이 사라지므로 두고 올리기만.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (['home', 'kids'].includes(parseRoute(location.hash).name)) return location.reload();
  flushNow();
});
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');   // 개발 중에는 캐시 없이
