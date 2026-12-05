// 유튜브 영상을 앱 안에 넣을 수 있는지(퍼가기 허용) 확인: node tools/check-embed.mjs <영상 주소>
// 출력: ok | blocked | missing | unknown. ok일 때만 신문의 video에 넣는다.
import { pathToFileURL } from 'node:url';
import { youtubeId } from '../site/js/ui/media.js';

export function embedVerdict(status) {
  if (status === 200) return 'ok';
  if (status === 401 || status === 403) return 'blocked';   // 퍼가기 금지
  if (status === 404) return 'missing';                      // 없거나 비공개
  return 'unknown';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = process.argv[2];
  let verdict = 'missing';
  if (url && youtubeId(url)) {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
      verdict = embedVerdict(r.status);
    } catch { verdict = 'unknown'; }
  }
  console.log(verdict);
  process.exitCode = verdict === 'ok' ? 0 : 1;
}
