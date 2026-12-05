import { parseRoute } from './router.js';
import { loadState, saveState } from './store.js';
import { initSync, flushNow } from './sync.js';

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
  parent: () => import('./screens/parent.js'),
};

let state, ctx;
// 상태는 여기 하나. 화면과 동기화가 모두 이 함수로 저장한다.
const setState = s => { state = s; if (ctx) ctx.state = s; return saveState(s); };
const currentKid = () => localStorage.getItem('kid');

async function show() {
  const route = parseRoute(location.hash);
  let name = route.name;
  const ready = state.family && state.pinHash && state.deviceKids.length;
  if (!ready) name = 'setup';
  let kid = state.kids.find(k => k.id === currentKid() && state.deviceKids.includes(k.id));
  if (ready && !kid && name !== 'kids' && name !== 'parent') name = 'kids';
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
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');   // 개발 중에는 캐시 없이
