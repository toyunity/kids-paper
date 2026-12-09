// 읽어주기(speechSynthesis), 녹음(MediaRecorder), 영상(YouTube IFrame API, youtube-nocookie)

export function youtubeId(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') ?? u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/)?.[2];
  return /^[\w-]{11}$/.test(id ?? '') ? id : null;
}

const MIMES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];   // 아이패드 Safari는 mp4만 됨
export const pickAudioMime = isSupported => MIMES.find(t => isSupported(t)) ?? null;
export const pickVoice = voices => voices.find(v => v.lang === 'ko-KR') ?? voices.find(v => /^ko/i.test(v.lang ?? '')) ?? null;
export const spokenMath = t => t.replace(/\s*[+−]\s*/g, m => m.includes('+') ? ' 더하기 ' : ' 빼기 ').replace(/(\d)\s*-\s*(\d)/g, '$1 빼기 $2');
export const splitSentences = text => text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);

// ---- 읽어주기
let voicesP;
function voices() {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return voicesP ??= new Promise(res => {
    speechSynthesis.addEventListener('voiceschanged', () => res(speechSynthesis.getVoices()), { once: true });
    setTimeout(() => res(speechSynthesis.getVoices()), 1500);
  });
}
export const koreanVoice = async () => pickVoice(await voices());

let speakToken = 0;
export function stopSpeak() {
  speakToken++;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}
export async function speak(sentences, { onSentence } = {}) {
  const voice = await koreanVoice();
  if (!voice) return;
  stopSpeak();
  const token = speakToken;
  for (let i = 0; i < sentences.length && token === speakToken; i++) {
    onSentence?.(i);
    await new Promise(res => {
      const u = new SpeechSynthesisUtterance(sentences[i]);
      Object.assign(u, { voice, lang: voice.lang, rate: 0.9, onend: res, onerror: res });
      speechSynthesis.speak(u);
    });
  }
  if (token === speakToken) onSentence?.(-1);
}

// [data-say] 버튼: 누르면 그 글을 읽어 준다. 한국어 음성이 있을 때만 .say 버튼을 보인다.
export function wireSay(root, { before } = {}) {
  root.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) { before?.(); speak([b.dataset.say]); } });
  return koreanVoice().then(v => {
    if (v && root.isConnected) root.querySelectorAll('.say').forEach(b => { b.hidden = false; });
    return v;
  });
}

// ---- 녹음 (maxMs가 지나면 저절로 멈춤)
export async function startRecording({ maxMs = 60000 } = {}) {
  const mime = pickAudioMime(t => !!globalThis.MediaRecorder?.isTypeSupported?.(t));
  if (!mime) throw { error: 'unsupported' };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { throw { error: 'denied' }; }
  const rec = new MediaRecorder(stream, { mimeType: mime }), chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise(res => {
    rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(new Blob(chunks, { type: mime.split(';')[0] })); };
  });
  rec.start(1000);
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs);
  return { mime, done, stop() { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); return done; } };
}

// ---- 영상: 끝나면 바로 플레이어를 없앤다(끝 화면의 추천 영상을 보이지 않게)
let apiP;
function ytApi() {
  return apiP ??= new Promise(res => {
    if (globalThis.YT?.Player) return res(globalThis.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(globalThis.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.append(s);
  });
}
export function mountVideo(el, url, { onEnded } = {}) {
  const id = youtubeId(url);
  let player = null, gone = false;
  const api = {
    get player() { return player; },
    destroy() { gone = true; try { player?.destroy(); } catch {} el.replaceChildren(); },
  };
  if (!id) return api;
  const box = document.createElement('div');
  el.replaceChildren(box);
  ytApi().then(YT => {
    if (gone) return;
    player = new YT.Player(box, {
      host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%',
      playerVars: { rel: 0, playsinline: 1, autoplay: 1, modestbranding: 1, iv_load_policy: 3 },
      events: { onStateChange: e => { if (e.data === YT.PlayerState.ENDED) { api.destroy(); onEnded?.(); } } },
    });
  });
  return api;
}
