// 이 기기를 쓰는 아이가 여럿이면 고른다. 한 명이면 바로 홈으로 간다.
import { LEVEL_LABEL } from '../logic/state.js';
import { esc } from '../ui/dom.js';

export function render(el, ctx) {
  const kids = ctx.state.deviceKids.map(id => ctx.state.kids.find(k => k.id === id)).filter(Boolean);
  if (kids.length === 1) { ctx.setKid(kids[0].id); return ctx.go('#/'); }
  el.innerHTML = `<header class="topbar"><h1 style="font-size:28px">누가 할까요?</h1></header>
    <div class="page"><div class="kid-pick">${kids.map(k => `
      <button data-id="${esc(k.id)}"><span class="avatar">${esc(k.name[0])}</span>${esc(k.name)}<span class="small">${LEVEL_LABEL[k.level]}</span></button>`).join('')}
    </div></div>`;
  el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { ctx.setKid(b.dataset.id); ctx.go('#/'); });
}
