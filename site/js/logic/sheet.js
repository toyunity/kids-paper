// 학습지 틀의 순수 계산(그림 학습지 스펙 5.1): 한 장 채점, 고치기 단계, 번호 띠
export function gradeSheet(items, answers, isRight) {
  const marks = items.map((it, i) => answers[i] != null && isRight(it, answers[i]));
  const wrong = marks.flatMap((ok, i) => (ok ? [] : [i]));
  return { marks, correct: items.length - wrong.length, total: items.length, wrong };
}

// 그 문제에서 틀린 횟수(처음 풀 때 포함): 1번이면 힌트를 보고 다시, 2번부터는 정답을 보여 주고 따라 하기
export const fixMode = misses => (misses >= 2 ? 'reveal' : 'hint');

export const stripState = (n, answers, current) => Array.from({ length: n }, (_, i) => (i === current ? 'now' : answers[i] != null ? 'done' : 'todo'));
