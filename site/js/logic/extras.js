// 리코더 운지·음높이, 독서 기록, 토요일 복습 문제 모으기
export const NOTES = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si', 'do2', 're2'];
export const NOTE_LABEL = { do: '도', re: '레', mi: '미', fa: '파', sol: '솔', la: '라', si: '시', do2: '높은 도', re2: '높은 레' };

// 엄지(0)와 앞 구멍 1~7. 목록에 있는 구멍을 막는다.
const shut = holes => Array.from({ length: 8 }, (_, i) => holes.includes(i));
const ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const FINGERS = {
  do: ALL, re: [0, 1, 2, 3, 4, 5, 6], mi: [0, 1, 2, 3, 4, 5],
  sol: [0, 1, 2, 3], la: [0, 1, 2], si: [0, 1], do2: [0, 2], re2: [2],
};
export function fingering(note, system) {
  if (note === 'fa') return shut(system === 'baroque' ? [0, 1, 2, 3, 4, 6, 7] : [0, 1, 2, 3, 4]);
  return shut(FINGERS[note]);
}

const FREQ = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66];
export const noteFreq = note => FREQ[NOTES.indexOf(note)];

// 다 읽은 책이면 보너스 자격. 같은 책을 또 "다 읽었어요" 해도 한 번만.
export function addReading(kidRec, entry) {
  const bonus = !!entry.finished && !kidRec.reading.some(r => r.finished && r.title === entry.title);
  return { kidRec: { ...kidRec, reading: [...kidRec.reading, entry] }, bonus };
}

export const reviewItems = (issues, level) => issues.flatMap(i => i.levels?.[level]?.quiz ?? []).filter(q => q.type !== 'pick');
