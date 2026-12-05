import test from 'node:test'; import assert from 'node:assert/strict';
import { youtubeId, pickAudioMime, pickVoice, splitSentences } from '../site/js/ui/media.js';

test('youtubeId', () => {
  for (const u of ['https://youtu.be/abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk&t=3', 'https://www.youtube.com/shorts/abcdefghijk'])
    assert.equal(youtubeId(u), 'abcdefghijk');
  assert.equal(youtubeId('https://evil.com/watch?v=abcdefghijk'), null);
});
test('녹음 형식', () => {
  assert.equal(pickAudioMime(t => t === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickAudioMime(t => true), 'audio/webm;codecs=opus');
  assert.equal(pickAudioMime(() => false), null);
});
test('한국어 음성 (Review Focus 5)', () => {
  assert.equal(pickVoice([{ lang: 'en-US', name: 'A' }, { lang: 'ko-KR', name: 'Yuna' }]).name, 'Yuna');
  assert.equal(pickVoice([{ lang: 'en-US', name: 'A' }]), null);
});
test('문장 나누기', () => assert.deepEqual(splitSentences('안녕해요. 반가워요! 정말요?'), ['안녕해요.', '반가워요!', '정말요?']));
