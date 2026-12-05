import test from 'node:test'; import assert from 'node:assert/strict';
import { fingering, noteFreq, addReading, reviewItems, NOTES } from '../site/js/logic/extras.js';

test('리코더 운지', () => {
  assert.deepEqual(fingering('do', 'german'), [true,true,true,true,true,true,true,true]);
  assert.deepEqual(fingering('sol', 'german'), fingering('sol', 'baroque'));
  assert.notDeepEqual(fingering('fa', 'german'), fingering('fa', 'baroque'));
  assert.deepEqual(fingering('fa', 'baroque'), [true,true,true,true,true,false,true,true]);
  assert.deepEqual(fingering('fa', 'german'), [true,true,true,true,true,false,false,false]);
  assert.equal(noteFreq('la'), 880); assert.equal(noteFreq('do'), 523.25);
});
test('독서 기록 보너스', () => {
  const { kidRec, bonus } = addReading({ reading: [], stamps: [] }, { date:'2027-01-11', title:'책', finished:true });
  assert.equal(bonus, true); assert.equal(kidRec.reading.length, 1);
  assert.equal(addReading(kidRec, { date:'2027-01-12', title:'책2', pages:10, finished:false }).bonus, false);
});
test('토요일 복습', () => {
  const iss = { levels: { grade1: { quiz: [{ type:'ox' }, { type:'ox' }] }, preschool: { quiz: [{ type:'pick' }] } } };
  assert.equal(reviewItems([iss, iss], 'grade1').length, 4);
  assert.equal(reviewItems([iss], 'preschool').length, 0);
});
