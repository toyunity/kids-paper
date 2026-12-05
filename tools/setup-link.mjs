// 가족 코드와 설정 링크 만들기 (아빠가 직접 실행, 파일로는 아무것도 쓰지 않음)
// node tools/setup-link.mjs <중계 웹 앱 URL> <앱 주소> 우리집 [처제네 …]
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { NAME_RE } from '../site/js/logic/state.js';

const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function makeCode(len = 16) {
  let s = '';
  while (s.length < len) for (const b of randomBytes(len * 2)) if (b < 248 && s.length < len) s += B62[b % 62];   // 248 = 62×4, 치우침 없게
  return s;
}

export function setupLinks(relayUrl, appUrl, families) {
  if (!/^https:\/\/\S+$/.test(relayUrl)) throw new Error('중계 URL은 https://로 시작해야 해요');
  if (!/^https?:\/\/\S+$/.test(appUrl)) throw new Error('앱 주소를 확인해 주세요');
  const bad = families.find(f => !NAME_RE.test(f));
  if (!families.length || bad !== undefined) throw new Error(`가족 이름은 한글·영문·숫자 1~20자: ${bad ?? '(없음)'}`);
  const codes = Object.fromEntries(families.map(f => [f, makeCode()]));
  const base = appUrl.replace(/#.*$/, '');
  const links = Object.fromEntries(families.map(f => [f, `${base}#/setup?${new URLSearchParams({ relay: relayUrl, family: f, code: codes[f] })}`]));
  return { codes, links };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [relayUrl, appUrl, ...families] = process.argv.slice(2);
  try {
    const { codes, links } = setupLinks(relayUrl ?? '', appUrl ?? '', families);
    console.log('1) 중계 스크립트 → 프로젝트 설정 → 스크립트 속성 FAMILY_CODES 값:\n');
    console.log(JSON.stringify(codes));
    console.log('\n2) 가족별 설정 링크 (그 가족 태블릿에서 열기, 다른 곳에 올리지 마세요):\n');
    for (const [f, link] of Object.entries(links)) console.log(`${f}: ${link}`);
    console.log('\n코드를 바꾸려면 다시 실행해서 스크립트 속성과 링크를 둘 다 바꾸면 돼요.');
  } catch (e) {
    console.error(e.message);
    console.error('사용법: node tools/setup-link.mjs <중계 웹 앱 URL> <앱 주소> 우리집 [처제네 …]');
    process.exitCode = 1;
  }
}
