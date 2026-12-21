// Testes de velocidade, cronômetro e exportação. Rode com: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jumpHeightCm, secondsBetween, segmentSpeeds, trajectorySummary } from './kinematics.js';
import { analysisToCsv } from './export.js';

// 200 px = 100 cm, então 1 px = 0,5 cm
const calibration = { frame: 0, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], cm: 100 };

test('tempo entre quadros a 240 fps', () => {
  assert.equal(secondsBetween(0, 240, 240), 1);
  assert.equal(secondsBetween(120, 60, 240), 0.25);
});

test('altura de salto pelo tempo de voo: 0,5 s dá cerca de 30,7 cm', () => {
  assert.equal(Math.round(jumpHeightCm(0.5) * 10) / 10, 30.7);
});

test('velocidade: 100 px (50 cm) em 24 quadros a 240 fps = 0,1 s, dá 5 m/s', () => {
  const points = [{ x: 0, y: 0, frame: 0 }, { x: 100, y: 0, frame: 24 }];
  const [segment] = segmentSpeeds(points, calibration, 240);
  assert.equal(segment.unit, 'm/s');
  assert.ok(Math.abs(segment.speed - 5) < 1e-9);
});

test('sem calibração, a velocidade sai em px/s', () => {
  const [segment] = segmentSpeeds([{ x: 0, y: 0, frame: 0 }, { x: 0, y: 30, frame: 8 }], null, 240);
  assert.equal(segment.unit, 'px/s');
  assert.equal(segment.speed, 900);
});

test('pontos fora de ordem são ordenados pelo quadro', () => {
  const points = [{ x: 100, y: 0, frame: 24 }, { x: 0, y: 0, frame: 0 }];
  assert.equal(segmentSpeeds(points, calibration, 240)[0].frame, 24);
});

test('resumo da trajetória: média e máxima', () => {
  const points = [{ x: 0, y: 0, frame: 0 }, { x: 100, y: 0, frame: 24 }, { x: 300, y: 0, frame: 48 }];
  const summary = trajectorySummary(points, calibration, 240);
  assert.ok(Math.abs(summary.max - 10) < 1e-9); // segundo trecho: 100 cm em 0,1 s
  assert.ok(Math.abs(summary.average - 7.5) < 1e-9); // 150 cm em 0,2 s
});

test('CSV no padrão brasileiro', () => {
  const csv = analysisToCsv({
    captureFps: 240,
    calibration,
    annotations: [
      { type: 'distance', frame: 0, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
      { type: 'timer', frame: 10, endFrame: 130 },
      { type: 'text', frame: 2, points: [{ x: 1, y: 1 }], text: 'joelho; direito' },
    ],
    review: { reviewer: 'Prof', grade: 8.5, summary: 'Bom', comments: [{ id: 'c', frame: 3, text: 'olhe o tronco' }] },
  });
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'tipo;quadro;tempo_real_s;valor;unidade;detalhe');
  assert.ok(lines.includes('calibracao;1;0,000;100,0;cm;medida de referência'));
  assert.ok(lines.includes('distancia;1;0,000;50,0;cm;'));
  assert.ok(lines.some((l) => l.startsWith('cronometro;11;0,042;0,500;s;')));
  assert.ok(lines.includes('texto;3;0,008;;;"joelho; direito"'));
  assert.ok(lines.includes('comentario_avaliador;4;0,013;;;olhe o tronco'));
  assert.ok(lines.includes('nota_avaliador;;;8,5;;Bom'));
});

test('CSV não deixa texto virar fórmula no Excel', () => {
  const csv = analysisToCsv({
    captureFps: 240,
    calibration: null,
    annotations: [{ id: 't', type: 'text', frame: 0, points: [{ x: 0, y: 0 }], text: '=HYPERLINK("x")' }],
    review: { reviewer: '', grade: null, summary: '', comments: [{ id: 'c', frame: 0, points: [{ x: 0, y: 0 }], text: '-tronco' }] },
  });
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes(";'-tronco"));
});
