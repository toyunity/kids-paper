// 도장, 보너스 도장, 리워드. 모두 새 객체를 돌려준다(입력을 바꾸지 않음).
import { weekday, addDays } from './dates.js';

export function dayComplete(dayRec, tasks) {
  return tasks.filter(t => t !== 'review').every(t => dayRec?.tasks?.[t]?.done);
}

export function applyStamp(kidRec, date) {
  if (kidRec.stamps.some(s => s.kind === 'day' && s.date === date)) return kidRec;
  return { ...kidRec, stamps: [...kidRec.stamps, { date, kind: 'day' }] };
}

export function markRedo(kidRec, date, taskId) {
  if (taskId === 'lesson') return kidRec;   // 수업은 다시 열면 다음 수업이 열려 그날 기록을 덮어씀
  const day = kidRec.days[date] ?? { tasks: {}, redo: [] };
  const task = { ...day.tasks[taskId], done: false };
  const redo = day.redo.includes(taskId) ? day.redo : [...day.redo, taskId];
  return { ...kidRec, days: { ...kidRec.days, [date]: { ...day, tasks: { ...day.tasks, [taskId]: task }, redo } } };
}

export function weekComplete(kidRec, friday) {
  if (weekday(friday) !== 5) return false;
  return [-4, -3, -2, -1, 0].every(n => kidRec.days[addDays(friday, n)]?.tasks?.paper?.done);
}

export function addBonus(kidRec, date, reason) {
  if (kidRec.stamps.some(s => s.kind === 'bonus' && s.reason === reason)) return kidRec;
  return { ...kidRec, stamps: [...kidRec.stamps, { date, kind: 'bonus', reason }] };
}

export const stampCount = kidRec => kidRec.stamps.length;

const open = kid => kid.rewards.filter(r => !r.givenAt);
export const rewardsDue = (kid, count) => open(kid).filter(r => r.at <= count);
export const nextReward = (kid, count) => open(kid).find(r => r.at > count) ?? null;

const sortRewards = rs => [...rs].sort((a, b) => a.at - b.at);

export function upsertReward(kid, { id, at, label }) {
  label = String(label ?? '').trim();
  if (!Number.isInteger(at) || at < 1 || label.length < 1 || label.length > 30) return kid;
  if (!id) {
    const newId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return { ...kid, rewards: sortRewards([...kid.rewards, { id: newId, at, label, givenAt: null }]) };
  }
  const old = kid.rewards.find(r => r.id === id);
  if (!old || old.givenAt) return kid;
  return { ...kid, rewards: sortRewards(kid.rewards.map(r => (r.id === id ? { ...r, at, label } : r))) };
}

export function removeReward(kid, id) {
  const old = kid.rewards.find(r => r.id === id);
  if (!old || old.givenAt) return kid;
  return { ...kid, rewards: kid.rewards.filter(r => r.id !== id) };
}

export function giveReward(kid, id, date) {
  const old = kid.rewards.find(r => r.id === id);
  if (!old || old.givenAt) return kid;
  return { ...kid, rewards: kid.rewards.map(r => (r.id === id ? { ...r, givenAt: date } : r)) };
}

// 할 일 하나를 끝냄. 다시 하기 목록에서도 뺀다.
export function doneTask(kidRec, date, taskId, data, at) {
  const day = kidRec.days[date] ?? { tasks: {}, redo: [] };
  return { ...kidRec, days: { ...kidRec.days, [date]: {
    ...day,
    tasks: { ...day.tasks, [taskId]: { done: true, at, data } },
    redo: day.redo.filter(t => t !== taskId),
  } } };
}
