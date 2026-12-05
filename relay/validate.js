// 중계 요청 검증과 드라이브 경로. Apps Script(전역 함수)와 Node 테스트(module.exports)에서 같이 쓴다.
var NAME_RE = /^[A-Za-z0-9가-힣_-]{1,20}$/;
var PATH_RE = /^(state\.json|\d{4}-\d{2}-\d{2}\/(day\.json|[a-z0-9-]{1,40}\.(jpg|png|webm|mp4|m4a|json)))$/;
var MAX_DATA = 8000000;   // base64 글자 수 (약 6MB 파일)
var ROOT_FOLDER = '키즈신문 기록';

function validateRequest(req, codes) {
  if (!req || typeof req !== 'object') return 'bad-request';
  if (req.action !== 'put' && req.action !== 'get') return 'bad-request';
  var known = typeof req.family === 'string' && Object.prototype.hasOwnProperty.call(codes, req.family);
  if (!known || typeof req.code !== 'string' || codes[req.family] !== req.code) return 'bad-code';
  if (!NAME_RE.test(req.family) || typeof req.kid !== 'string' || !NAME_RE.test(req.kid)) return 'bad-path';
  if (typeof req.path !== 'string' || !PATH_RE.test(req.path)) return 'bad-path';
  if (req.action === 'get') return null;
  if (req.encoding !== 'utf8' && req.encoding !== 'base64') return 'bad-request';
  if (typeof req.mime !== 'string' || req.mime.length > 100 || typeof req.data !== 'string') return 'bad-request';
  if (req.data.length > MAX_DATA) return 'too-big';
  return null;
}

function filePathFor(req) {
  return [ROOT_FOLDER, req.family, req.kid].concat(req.path.split('/'));
}

if (typeof module !== 'undefined') module.exports = { validateRequest, filePathFor };
