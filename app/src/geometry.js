// Contas de geometria usadas nas medições. Não mexem na tela, por isso são fáceis de testar.
//
// Todos os pontos estão em PIXELS DO VÍDEO (de 0 até videoWidth/videoHeight), e não da tela.
// Assim uma análise salva no celular abre igual no PC, mesmo com telas de tamanhos diferentes.

// Distância em linha reta entre dois pontos, em pixels do vídeo.
export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// Ângulo no vértice `vertex`, formado pelos segmentos vertex→a e vertex→c, em graus (0 a 180).
// Exemplo: quadril (a), joelho (vertex) e tornozelo (c) dão o ângulo do joelho.
export function angleAt(a, vertex, c) {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = c.x - vertex.x;
  const v2y = c.y - vertex.y;
  const dot = v1x * v2x + v1y * v2y; // produto escalar
  const cross = v1x * v2y - v1y * v2x; // produto vetorial (só o tamanho importa)
  return (Math.abs(Math.atan2(cross, dot)) * 180) / Math.PI;
}

// Inclinação de um segmento em relação à horizontal, em graus (0 a 90).
// 0° é deitado, 90° é em pé. Útil para o tronco ou para uma perna.
export function inclination(a, b) {
  const degrees = (Math.abs(Math.atan2(b.y - a.y, b.x - a.x)) * 180) / Math.PI;
  return degrees > 90 ? 180 - degrees : degrees;
}

// Converte pixels do vídeo em centímetros usando a calibração.
// A calibração é uma linha desenhada sobre algo de tamanho conhecido (uma trena, um cone de 1 m).
// Devolve null se não houver calibração.
export function pixelsToCm(pixels, calibration) {
  if (!calibration) return null;
  const referencePixels = distance(calibration.points[0], calibration.points[1]);
  if (referencePixels === 0) return null;
  return (pixels * calibration.cm) / referencePixels;
}

// Texto de um comprimento: em cm se houver calibração, senão em pixels.
export function formatLength(pixels, calibration) {
  const cm = pixelsToCm(pixels, calibration);
  if (cm === null) return `${Math.round(pixels)} px`;
  if (cm >= 100) return `${(cm / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m`;
  return `${cm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`;
}

export function formatDegrees(degrees) {
  return `${degrees.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}°`;
}

// Onde o vídeo realmente aparece dentro do elemento <video>.
// Com object-fit: contain, sobram faixas pretas nas laterais ou em cima e embaixo.
// Devolve o deslocamento (x, y) e a escala de pixel do vídeo para pixel da tela.
export function contentRect(elementWidth, elementHeight, videoWidth, videoHeight) {
  const scale = Math.min(elementWidth / videoWidth, elementHeight / videoHeight);
  return {
    x: (elementWidth - videoWidth * scale) / 2,
    y: (elementHeight - videoHeight * scale) / 2,
    scale,
  };
}
