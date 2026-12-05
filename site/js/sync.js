// 드라이브로 올리기. Task 14에서 채운다 — 지금은 상태를 그대로 돌려주는 빈 함수.
export const enqueueState = (state, kid) => state;
export const enqueueDay = (state, kid, date) => state;
export const enqueueMedia = (state, kid, date, name, mime, key) => state;
export const flushNow = async state => state;
