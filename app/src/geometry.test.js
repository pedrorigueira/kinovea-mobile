// Testes das contas de geometria. Rode com: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleAt, contentRect, distance, formatLength, inclination, pixelsToCm } from './geometry.js';

test('distância entre dois pontos', () => {
  assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});

test('ângulo reto no vértice', () => {
  assert.equal(Math.round(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 })), 90);
});

test('ângulo raso (perna esticada) dá 180°', () => {
  assert.equal(Math.round(angleAt({ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 0, y: 100 })), 180);
});

test('ângulo não depende da ordem das pontas', () => {
  const a = { x: 3, y: 1 };
  const b = { x: 0, y: 0 };
  const c = { x: 1, y: 4 };
  assert.equal(angleAt(a, b, c), angleAt(c, b, a));
});

test('inclinação: horizontal 0°, vertical 90°, diagonal 45°', () => {
  assert.equal(inclination({ x: 0, y: 0 }, { x: 10, y: 0 }), 0);
  assert.equal(inclination({ x: 0, y: 0 }, { x: 0, y: -10 }), 90);
  assert.equal(Math.round(inclination({ x: 0, y: 0 }, { x: -10, y: 10 })), 45);
});

test('calibração: 200 px valem 100 cm, então 50 px valem 25 cm', () => {
  const calibration = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], cm: 100 };
  assert.equal(pixelsToCm(50, calibration), 25);
  assert.equal(formatLength(50, calibration), '25 cm');
  assert.equal(formatLength(300, calibration), '1,5 m');
});

test('sem calibração mostra pixels', () => {
  assert.equal(formatLength(42.4, null), '42 px');
});

test('vídeo em pé (1080x1920) numa área deitada fica centralizado', () => {
  const r = contentRect(400, 300, 1080, 1920);
  assert.equal(r.y, 0);
  assert.ok(Math.abs(r.x - (400 - 1080 * r.scale) / 2) < 1e-9);
  assert.ok(Math.abs(r.scale - 300 / 1920) < 1e-9);
});

// --- Formato da análise ---
import { analysisFileName, buildAnalysis, parseAnalysis } from './analysis.js';

test('análise salva e lida de volta é igual', () => {
  const drawing = {
    calibration: { frame: 0, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], cm: 50 },
    annotations: [{ id: 'a', type: 'angle', frame: 3, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }] }],
  };
  const saved = buildAnalysis({ video: { name: 'salto.mp4' }, captureFps: 240, drawing });
  const loaded = parseAnalysis(JSON.stringify(saved));
  assert.deepEqual(loaded.annotations, drawing.annotations);
  assert.deepEqual(loaded.calibration, drawing.calibration);
  assert.equal(loaded.captureFps, 240);
});

test('arquivo que não é análise dá erro em português', () => {
  assert.throws(() => parseAnalysis('{"a":1}'), /não é uma análise/);
  assert.throws(() => parseAnalysis('isso não é json'), /JSON válido/);
});

test('nome do arquivo da análise', () => {
  assert.equal(analysisFileName('salto.mp4'), 'salto.analise.json');
  assert.equal(analysisFileName('20261220_salto.final.mov'), '20261220_salto.final.analise.json');
});

// --- Arquivos estragados não podem travar o app ---
import { sanitizeAnalysis, scaleAnalysis } from './analysis.js';

test('sanitizeAnalysis descarta desenhos estragados e mantém os bons', () => {
  const clean = sanitizeAnalysis({
    format: 'kinovea-mobile-analysis',
    version: 1,
    captureFps: 'abc',
    video: null,
    calibration: { frame: 0, points: [{ x: 1, y: 1 }, { x: 1, y: 1 }], cm: 100 },
    annotations: [
      { id: 'ok', type: 'angle', frame: 3, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }] },
      { id: 'faltando', type: 'angle', frame: 3, points: [{ x: 0, y: 0 }] },
      { id: 'quadro', type: 'line', frame: -1, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
      { id: 'nan', type: 'line', frame: 1, points: [{ x: 'a', y: 0 }, { x: 1, y: 1 }] },
      { type: 'text', frame: 2, points: [{ x: 5, y: 5 }], text: 'sem id' },
      { id: 'tempo', type: 'timer', frame: 50, endFrame: 10 },
      'lixo',
      null,
    ],
    review: { reviewer: 'Ana', grade: 15, comments: [{ frame: 1, points: [{ x: 1, y: 1 }], text: 'ok' }, { frame: 1 }] },
  });
  assert.equal(clean.captureFps, 240);
  assert.equal(clean.video.name, 'vídeo sem nome');
  assert.equal(clean.calibration, null); // referência de tamanho zero
  assert.deepEqual(clean.annotations.map((a) => a.id), ['ok', 'importado-4', 'tempo']);
  assert.deepEqual([clean.annotations[2].frame, clean.annotations[2].endFrame], [10, 50]);
  assert.equal(clean.review.grade, null); // nota fora de 0 a 10
  assert.equal(clean.review.comments.length, 1);
});

test('scaleAnalysis ajusta os pontos para outra resolução', () => {
  const a = sanitizeAnalysis({
    format: 'kinovea-mobile-analysis',
    version: 2,
    calibration: { frame: 0, points: [{ x: 0, y: 0 }, { x: 300, y: 0 }], cm: 100 },
    annotations: [{ id: 'd', type: 'distance', frame: 0, points: [{ x: 300, y: 150 }, { x: 600, y: 150 }] }],
    review: null,
  });
  const b = scaleAnalysis(a, 2 / 3, 2 / 3);
  assert.deepEqual(b.annotations[0].points[1], { x: 400, y: 100 });
  assert.equal(a.annotations[0].points[1].x, 600); // o original não muda
});
