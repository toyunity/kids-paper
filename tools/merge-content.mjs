// 예약 작업이 올린 신문 브랜치를 main에 합친다: node tools/merge-content.mjs <브랜치 커밋 SHA>
// GitHub Actions가 main의 이 파일로 실행한다(브랜치의 코드는 실행하지 않음).
// 브랜치가 신문 파일 말고 다른 것을 하나라도 바꿨으면 그 주는 아무것도 합치지 않는다(비축 주제가 대신함).
// 가져온 웹 페이지에 숨은 지시로 앱 코드가 바뀌어 아이 태블릿에 배포되는 일을 막기 위해서다.
import { execFileSync } from 'node:child_process';

const ALLOWED = /^(site\/content\/index\.json|site\/content\/(issues|spares)\/[A-Za-z0-9-]+\.json|site\/content\/problems\/\d{4}-\d{2}-\d{2}\.json|tools\/topics\.json)$/;
const git = (...a) => execFileSync('git', a).toString();

const sha = process.argv[2] ?? '';
if (!/^[0-9a-f]{40}$/.test(sha)) { console.error('커밋 SHA가 필요해요 — 합치지 않음'); process.exit(1); }

// 브랜치가 갈라진 곳부터 바뀐 파일. 일반 파일(100644)을 더하거나 고친 것만 허용한다.
const base = git('merge-base', 'HEAD', sha).trim();
const bad = git('diff', '--raw', '--no-renames', base, sha).split('\n').filter(Boolean).map(line => {
  const [meta, path] = line.split('\t');
  const [, mode, , , status] = meta.split(/\s+/);   // :옛모드 새모드 옛해시 새해시 상태
  return { path, ok: ALLOWED.test(path) && mode === '100644' && (status === 'A' || status === 'M') };
}).filter(f => !f.ok);

if (bad.length) {
  console.error(`신문 파일이 아닌 변경이 있어요 — 합치지 않음:\n${bad.map(f => `  ${f.path}`).join('\n')}`);
  process.exit(1);
}
git('merge', '--no-ff', '--no-edit', '-m', `content: 신문 브랜치 합치기 (${sha.slice(0, 7)})`, sha);
console.log('합쳤어요');
