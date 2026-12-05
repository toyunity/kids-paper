// 날짜는 언제나 기기의 현지 날짜 'YYYY-MM-DD'. toISOString()은 UTC라 KST 오전 9시 전에는 어제가 된다.
const pad = n => String(n).padStart(2, '0');
export const localDateStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };
export const weekday = date => parse(date).getDay();
export const addDays = (date, n) => { const d = parse(date); d.setDate(d.getDate() + n); return localDateStr(d); };
export const todayStr = () => localDateStr(new Date());
