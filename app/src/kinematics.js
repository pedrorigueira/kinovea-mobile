// Contas de movimento: velocidade numa trajetória e tempos entre quadros.
// Não mexem na tela, por isso são fáceis de testar.
import { distance, pixelsToCm } from './geometry.js';

export const GRAVITY = 9.81; // m/s²

// Tempo real, em segundos, entre dois quadros.
export function secondsBetween(startFrame, endFrame, captureFps) {
  return Math.abs(endFrame - startFrame) / captureFps;
}

// Altura de um salto a partir do tempo de voo (do quadro em que o pé sai do chão até o que volta).
// Fórmula clássica: h = g · t² / 8. Devolve centímetros.
export function jumpHeightCm(flightSeconds) {
  return ((GRAVITY * flightSeconds * flightSeconds) / 8) * 100;
}

// Velocidade em cada trecho da trajetória.
// points: [{ x, y, frame }] em pixels do vídeo, em qualquer ordem.
// Devolve [{ frame, speed, unit }] para cada ponto a partir do segundo, onde frame é o quadro
// do fim do trecho e speed é em m/s (com calibração) ou px/s (sem).
export function segmentSpeeds(points, calibration, captureFps) {
  const sorted = [...points].sort((a, b) => a.frame - b.frame);
  const result = [];
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    const seconds = secondsBetween(a.frame, b.frame, captureFps);
    if (seconds === 0) continue;
    const pixels = distance(a, b);
    const cm = pixelsToCm(pixels, calibration);
    if (cm === null) result.push({ frame: b.frame, speed: pixels / seconds, unit: 'px/s' });
    else result.push({ frame: b.frame, speed: cm / 100 / seconds, unit: 'm/s' });
  }
  return result;
}

// Resumo de uma trajetória: velocidade média (distância total / tempo total) e máxima.
export function trajectorySummary(points, calibration, captureFps) {
  const speeds = segmentSpeeds(points, calibration, captureFps);
  if (speeds.length === 0) return null;
  const sorted = [...points].sort((a, b) => a.frame - b.frame);
  let pixels = 0;
  for (let i = 1; i < sorted.length; i++) pixels += distance(sorted[i - 1], sorted[i]);
  const seconds = secondsBetween(sorted[0].frame, sorted.at(-1).frame, captureFps);
  const cm = pixelsToCm(pixels, calibration);
  const unit = speeds[0].unit;
  const average = cm === null ? pixels / seconds : cm / 100 / seconds;
  const max = Math.max(...speeds.map((s) => s.speed));
  return { average, max, unit, seconds, distancePx: pixels, distanceCm: cm };
}

export function formatSpeed(speed, unit) {
  const digits = unit === 'm/s' ? 2 : 0;
  return `${speed.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;
}
