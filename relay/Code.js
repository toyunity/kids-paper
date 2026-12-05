// 드라이브 중계: 앱이 보낸 기록을 아빠 드라이브의 '키즈신문 기록' 폴더에 저장하고, 복원할 때 돌려준다.
// 가족 코드는 스크립트 속성 FAMILY_CODES({"가족이름":"코드"})에만 둔다. validate.js와 같이 붙여 넣는다.

function doPost(e) {
  var res;
  try {
    res = handle(JSON.parse(e.postData.contents));
  } catch (err) {
    res = { ok: false, error: err instanceof SyntaxError ? 'bad-request' : 'server' };
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function handle(req) {
  var codes = JSON.parse(PropertiesService.getScriptProperties().getProperty('FAMILY_CODES') || '{}');
  var bad = validateRequest(req, codes);
  if (bad) return { ok: false, error: bad };
  var parts = filePathFor(req), name = parts.pop();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);   // 두 기기가 같은 폴더를 동시에 만들지 않게
  try {
    var folder = DriveApp.getRootFolder();
    for (var i = 0; i < parts.length && folder; i++) folder = childFolder(folder, parts[i], req.action === 'put');
    if (!folder) return { ok: false, error: 'not-found' };
    var files = folder.getFilesByName(name);
    if (req.action === 'get') {
      if (!files.hasNext()) return { ok: false, error: 'not-found' };
      var found = files.next().getBlob(), text = /\.json$/.test(name);
      return { ok: true, encoding: text ? 'utf8' : 'base64', data: text ? found.getDataAsString('UTF-8') : Utilities.base64Encode(found.getBytes()) };
    }
    while (files.hasNext()) files.next().setTrashed(true);   // 같은 활동을 다시 하면 덮어쓴다(이전 것은 휴지통)
    var blob = req.encoding === 'base64'
      ? Utilities.newBlob(Utilities.base64Decode(req.data), req.mime, name)
      : Utilities.newBlob(req.data, req.mime, name);
    folder.createFile(blob);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function childFolder(parent, name, create) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return create ? parent.createFolder(name) : null;
}
