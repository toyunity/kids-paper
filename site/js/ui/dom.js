// 사람이 넣은 글(아이 이름, 책 제목 등)을 HTML에 넣기 전에 꼭 거친다.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
