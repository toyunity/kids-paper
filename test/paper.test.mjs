import test from 'node:test'; import assert from 'node:assert/strict';
import { gradeQuiz, highlightSegments, evidenceIndex, mediaName, gradeHanja } from '../site/js/logic/paper.js';

test('채점', () => {
  const q = [{ type:'ox', answer:true }, { type:'choice', answer:2 }, { type:'pick', answer:0 }];
  assert.deepEqual(gradeQuiz(q, [true, 1, 0]), { correct: 2, total: 3, wrong: [1] });
});
test('오늘의 단어 강조', () => {
  assert.deepEqual(highlightSegments('거북은 노화가 느려요. 노화란', '노화'),
    [{ text:'거북은 ', word:false }, { text:'노화', word:true }, { text:'가 느려요. ', word:false }, { text:'노화', word:true }, { text:'란', word:false }]);
});
test('근거 문장 찾기', () => assert.equal(evidenceIndex(['가.', '나는 사과.', '다.'], '사과'), 1));
test('미디어 이름은 활동마다 고정 (Review Focus 4)', () => {
  assert.equal(mediaName('draw', 1, 2, 'image/jpeg'), 'paper-a1-p2.jpg');
  assert.equal(mediaName('voice', 0, null, 'audio/mp4'), 'paper-a0-voice.m4a');
  assert.equal(mediaName('read', null, null, 'audio/webm;codecs=opus'), 'paper-read.webm');
  assert.equal(mediaName('voice', 2, 1, 'audio/mp4'), 'paper-a2-p1-voice.m4a');   // 상상하기 칸마다 따로
  assert.equal(mediaName('draw', 0, null, 'image/jpeg', 'trace'), 'trace-a0.jpg');       // 따라 쓰기 할 일은 신문과 따로
});
test('같은 한자 찾기 채점은 고른 집합이 답과 같을 때만', () => {
  assert.equal(gradeHanja([1, 0], [0, 1]), true);
  assert.equal(gradeHanja([0], [0, 1]), false);
  assert.equal(gradeHanja([0, 1, 2], [0, 1]), false);
  assert.equal(gradeHanja([0, 2], [0, 1]), false);
});
