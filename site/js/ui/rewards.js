// 아이별 리워드 편집기 (부모가 직접 정함): 추가·수정·삭제, 도장이 모이면 [지급 완료]. 첫 설정과 부모 모드가 같이 씀.
import { stampCount, rewardsDue, upsertReward, removeReward, giveReward } from '../logic/stamps.js';
import { todayStr } from '../logic/dates.js';
import { enqueueState } from '../sync.js';
import { esc } from './dom.js';

export function rewardEditor(box, ctx, kidId) {
  const kidOf = () => ctx.state.kids.find(k => k.id === kidId);
  function draw(error = '') {
    const kid = kidOf(), count = stampCount(ctx.state.records[kidId]);
    box.innerHTML = `
      ${rewardsDue(kid, count).map(r => `<div class="note row due"><span class="j" style="flex:1">🎁 ${esc(r.label)} · 도장 ${r.at}개 모음</span><button type="button" data-give="${r.id}">지급 완료</button></div>`).join('')}
      <div class="rw-list">${kid.rewards.map(r => (r.givenAt
        ? `<div class="rw given"><span class="j">${r.at}개</span><span>${esc(r.label)}</span><span class="small">${esc(r.givenAt)} 지급함</span></div>`
        : `<div class="rw" data-id="${r.id}"><input type="number" inputmode="numeric" min="1" max="999" value="${r.at}" aria-label="도장 수"><input value="${esc(r.label)}" maxlength="30" aria-label="리워드 이름"><button type="button" data-save>저장</button><button type="button" data-del>삭제</button></div>`)).join('')}</div>
      <div class="rw add"><input type="number" inputmode="numeric" min="1" max="999" placeholder="도장 수" aria-label="새 리워드 도장 수"><input maxlength="30" placeholder="예: 보드게임 하기" aria-label="새 리워드 이름"><button type="button" class="primary" data-add>추가</button></div>
      <p class="err" aria-live="polite">${esc(error)}</p>`;
  }
  async function update(change) {
    const kid = kidOf(), next = change(kid);
    if (next === kid) return draw('도장 수는 1 이상의 정수로, 이름은 1~30자로 써 주세요.');
    const st = { ...ctx.state, kids: ctx.state.kids.map(k => (k.id === kidId ? next : k)) };
    await ctx.save(enqueueState(st, kidId));
    draw();
  }
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.rw'), [at, label] = row ? [...row.querySelectorAll('input')].map(i => i.value) : [];
    if (b.dataset.give) update(k => giveReward(k, b.dataset.give, todayStr()));
    else if ('del' in b.dataset) update(k => removeReward(k, row.dataset.id));
    else if ('save' in b.dataset) update(k => upsertReward(k, { id: row.dataset.id, at: Number(at), label }));
    else if ('add' in b.dataset) update(k => upsertReward(k, { at: Number(at), label }));
  };
  draw();
}
