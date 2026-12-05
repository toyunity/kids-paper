// 사람이 넣은 글(아이 이름, 책 제목 등)을 HTML에 넣기 전에 꼭 거친다.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 받침에 맞는 조사: eul('바다') → '를', eul('하늘') → '을'. 한글이 아니면 '을(를)'
export const eul = name => { const c = String(name).charCodeAt(String(name).length - 1) - 0xAC00; return c >= 0 && c < 11172 ? (c % 28 ? '을' : '를') : '을(를)'; };
