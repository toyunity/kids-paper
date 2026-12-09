// 신문 화면의 순수 로직: 채점, 오늘의 단어 강조, 근거 문장 찾기, 미디어 이름

export function gradeQuiz(items, answers) {
  const wrong = items.map((q, i) => (answers[i] === q.answer ? -1 : i)).filter(i => i >= 0);
  return { correct: items.length - wrong.length, total: items.length, wrong };
}

export function highlightSegments(body, term) {
  if (!term) return [{ text: body, word: false }];
  return body.split(term).flatMap((text, i) => (i ? [{ text: term, word: true }, { text, word: false }] : [{ text, word: false }]))
    .filter(s => s.text);
}

export const evidenceIndex = (sentences, evidence) => sentences.findIndex(s => s.includes(evidence) || evidence.includes(s));

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
// 같은 활동은 늘 같은 이름 → 다시 하면 덮어쓴다. task는 신문(paper)과 따라 쓰기(trace)를 나눈다.
export function mediaName(kind, actIndex, panel, mime, task = 'paper') {
  const ext = EXT[mime.split(';')[0]] ?? 'bin';
  if (kind === 'read') return `${task}-read.${ext}`;
  return `${task}-a${actIndex}${panel == null ? '' : `-p${panel}`}${kind === 'voice' ? '-voice' : ''}.${ext}`;
}

// 같은 한자 찾기: 고른 번호 집합이 답과 같을 때만 맞음
export const gradeHanja = (picked, answer) => picked.length === answer.length && answer.every(k => picked.includes(k));
