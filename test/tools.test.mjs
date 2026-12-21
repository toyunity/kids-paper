import test from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { embedVerdict } from '../tools/check-embed.mjs';
import { makeCode, setupLinks } from '../tools/setup-link.mjs';

test('퍼가기 판정', () => {
  assert.equal(embedVerdict(200), 'ok'); assert.equal(embedVerdict(401), 'blocked');
  assert.equal(embedVerdict(403), 'blocked'); assert.equal(embedVerdict(404), 'missing'); assert.equal(embedVerdict(500), 'unknown');
});
test('가족 코드', () => {
  const a = makeCode(), b = makeCode();
  assert.match(a, /^[A-Za-z0-9]{16}$/); assert.notEqual(a, b);
});
test('설정 링크는 앱의 설정 화면이 읽는 형식', async () => {
  const { parseRoute } = await import('../site/js/router.js');
  const { parseSetup } = await import('../site/js/logic/state.js');
  const out = setupLinks('https://script.google.com/macros/s/x/exec', 'https://example.github.io/kids-paper/', ['우리집', '처제네']);
  assert.deepEqual(Object.keys(out.codes), ['우리집', '처제네']);
  for (const [family, link] of Object.entries(out.links)) {
    const r = parseSetup(parseRoute(new URL(link).hash).params);
    assert.equal(r.ok, true); assert.equal(r.family.id, family); assert.equal(r.family.code, out.codes[family]);
  }
  assert.throws(() => setupLinks('http://x', 'https://a/', ['우리집']));
  assert.throws(() => setupLinks('https://x', 'https://a/', ['우리 집']));
});

test('주간 작업 안내에 그림 문제 규칙이 있다', async () => {
  const md = await readFile(new URL('../tools/weekly-routine.md', import.meta.url), 'utf8');
  for (const k of ['optionImages', 'fill', 'things', '첫 문제', '80%', 'sleep 2', '"explain","check"?', 'tools/photo-library.json']) assert.ok(md.includes(k), k);
});

test('사진 목록: 사람이 확인한 위키미디어 사진만, 무엇이 찍혔는지 이름이 있다', async () => {
  const { checkImage } = await import('../tools/validate-content.mjs');
  const { photos } = JSON.parse(await readFile(new URL('../tools/photo-library.json', import.meta.url), 'utf8'));
  assert.ok(photos.length >= 100);
  const errs = [];
  photos.forEach((p, i) => { checkImage(p, `photos[${i}]`, errs); if (!p.file) errs.push(`photos[${i}]: file 없음`); });
  assert.deepEqual(errs, []);
  assert.equal(new Set(photos.map(p => p.src)).size, photos.length);
});
