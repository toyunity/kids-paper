import { parseRoute } from './router.js';

const el = document.getElementById('app');

function show() {
  const { name } = parseRoute(location.hash);
  el.innerHTML = `<h1 class="screen-name">${name}</h1>`;
}

addEventListener('hashchange', show);
show();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
