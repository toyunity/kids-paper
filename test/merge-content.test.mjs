import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '../tools/merge-content.mjs');
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };

// main에 앱 파일과 신문 목록이 있는 저장소를 만들고, 신문 브랜치에서 change()로 파일을 바꾼다
function repo(change) {
  const dir = mkdtempSync(join(tmpdir(), 'merge-content-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, env }).toString().trim();
  const put = (p, s) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), s); };
  git('init', '-q', '-b', 'main');
  put('site/js/main.js', 'app'); put('site/content/index.json', '{"issues":[]}'); put('tools/topics.json', '[]');
  git('add', '-A'); git('commit', '-qm', 'init');
  git('checkout', '-qb', 'claude/content-2027-01-04');
  change(put, dir);
  git('add', '-A'); git('commit', '-qm', 'content: 2027-01-04 주');
  const sha = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  const run = spawnSync('node', [SCRIPT, sha], { cwd: dir, env });
  return { code: run.status, out: String(run.stdout) + String(run.stderr), head: git('rev-parse', 'HEAD'), main0: git('rev-parse', 'HEAD~0'), git };
}

test('신문 파일만 바꾼 브랜치는 main에 합침', () => {
  const r = repo(put => { put('site/content/issues/2027-01-04.json', '{}'); put('site/content/index.json', '{"issues":["2027-01-04"]}'); put('tools/topics.json', '[1]'); });
  assert.equal(r.code, 0, r.out);
  assert.equal(r.git('show', 'HEAD:site/content/index.json'), '{"issues":["2027-01-04"]}');
  assert.equal(r.git('show', 'HEAD:site/js/main.js'), 'app');
});

test('교과 문제 파일은 합침', () => {
  const r = repo(put => { put('site/content/problems/2027-01-04.json', '{}'); });
  assert.equal(r.code, 0, r.out);
  assert.equal(r.git('show', 'HEAD:site/content/problems/2027-01-04.json'), '{}');
});

for (const [name, change] of [
  ['앱 코드를 바꾸면', put => { put('site/content/issues/2027-01-04.json', '{}'); put('site/js/main.js', 'evil'); }],
  ['content 안에 html을 넣으면', put => { put('site/content/issues/x.html', '<script>'); }],
  ['다른 폴더의 json이면', put => { put('site/content/x/2027.json', '{}'); }],
  ['심볼릭 링크면', (put, dir) => { mkdirSync(join(dir, 'site/content/issues'), { recursive: true }); symlinkSync('/etc/hosts', join(dir, 'site/content/issues/2027-01-04.json')); }],
  ['워크플로를 바꾸면', put => { put('.github/workflows/pages.yml', 'x'); }],
  ['추천 도서 목록을 바꾸면', put => { put('site/content/books.json', '{}'); }],
  ['책장 책을 바꾸면', put => { put('site/content/library/x.json', '{}'); }],
  ['교육과정 계획을 바꾸면', put => { put('tools/curriculum.json', '{}'); }],
  ['문제 폴더에 html을 넣으면', put => { put('site/content/problems/x.html', '<script>'); }],
  ['수업 파일을 바꾸면', put => { put('site/content/lessons/m3-1-01.json', '{}'); }],
  ['문제 파일 이름이 날짜가 아니면', put => { put('site/content/problems/latest.json', '{}'); }],
]) {
  test(`${name} 아무것도 합치지 않음`, () => {
    const r = repo(change);
    assert.notEqual(r.code, 0);
    assert.equal(r.git('log', '--format=%s', '-1'), 'init');
    assert.match(r.out, /합치지 않음/);
  });
}
