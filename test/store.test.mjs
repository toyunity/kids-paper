import test from 'node:test'; import assert from 'node:assert/strict';
import { mediaKey } from '../site/js/store.js';
test('미디어 키 형식 (부모 화면 answerHtml이 media/로 알아봄)', () => assert.equal(mediaKey('haneul', '2026-12-21', 'lesson-a5.png'), 'media/haneul/2026-12-21/lesson-a5.png'));
