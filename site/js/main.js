import { parseRoute } from './router.js';
import { loadState, saveState } from './store.js';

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

let state;
const currentKid = () => localStorage.getItem('kid');

async function show() {
  const route = parseRoute(location.hash);
  let name = route.name;
  const ready = state.family && state.pinHash && state.deviceKids.length;
  if (!ready) name = 'setup';
  let kid = state.kids.find(k => k.id === currentKid() && state.deviceKids.includes(k.id));
  if (ready && !kid && name !== 'kids' && name !== 'parent') name = 'kids';
  const ctx = {
    state, kid, params: route.params,
    save: async s => { state = ctx.state = s; return saveState(s); },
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
addEventListener('hashchange', show);
show();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');   // 개발 중에는 캐시 없이
