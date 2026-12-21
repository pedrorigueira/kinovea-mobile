// Testes da lista de marcações (rode com: npm test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeMarks, frameRange } from './summary.js';

const base = {
  captureFps: 240,
  calibration: { frame: 0, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], cm: 100 },
  annotations: [
    { id: 'a', type: 'angle', frame: 10, points: [{ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 1, y: 0 }] },
    { id: 't', type: 'timer', frame: 20, endFrame: 140, points: [] },
    { id: 'r', type: 'trajectory', frame: 5, points: [{ x: 0, y: 0, frame: 5 }, { x: 100, y: 0, frame: 29 }] },
  ],
  review: { reviewer: 'Ana', grade: 8, summary: '', comments: [{ id: 'c', frame: 12, points: [{ x: 1, y: 1 }], text: 'olhe o tronco' }] },
};

test('frameRange de trajetória e cronômetro', () => {
  assert.deepEqual(frameRange(base.annotations[1]), [20, 140]);
  assert.deepEqual(frameRange(base.annotations[2]), [5, 29]);
  assert.deepEqual(frameRange(base.annotations[0]), [10, 10]);
});

test('describeMarks: ordem por quadro e valores', () => {
  const marks = describeMarks(base);
  assert.deepEqual(marks.map((m) => m.id), ['calibration', 'r', 'a', 'c', 't']);
  assert.equal(marks.find((m) => m.id === 'a').value, '90°');
  // 120 quadros a 240 fps = 0,5 s; salto de 30,7 cm
  const timer = marks.find((m) => m.id === 't');
  assert.equal(timer.value, '0,500 s');
  assert.match(timer.detail, /30,7 cm/);
  // 100 px = 50 cm em 24 quadros (0,1 s) = 5 m/s
  assert.equal(marks.find((m) => m.id === 'r').value, '5,00 m/s');
  assert.equal(marks.find((m) => m.id === 'c').value, 'olhe o tronco');
});

test('describeMarks ignora tipos desconhecidos', () => {
  const marks = describeMarks({ ...base, calibration: null, review: null, annotations: [{ id: 'x', type: 'futuro', frame: 1, points: [] }] });
  assert.equal(marks.length, 0);
});
