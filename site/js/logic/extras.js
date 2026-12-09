// 토요일 복습 문제 모으기
export const reviewItems = (issues, level) => issues.flatMap(i => i.levels?.[level]?.quiz ?? []).filter(q => q.type !== 'pick');
