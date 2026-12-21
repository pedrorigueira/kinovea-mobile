// Formato do arquivo de análise (.json) e salvamento automático no aparelho.
// A descrição completa do formato está em docs/formato-analise.md.

export const FORMAT = 'kinovea-mobile-analysis';
// Versão 2: novos tipos (trajectory, timer) e a avaliação (review). Arquivos da versão 1 continuam abrindo.
export const VERSION = 2;

// Monta o objeto que vai para o arquivo .json.
export function buildAnalysis({ video, captureFps, drawing }) {
  return {
    format: FORMAT,
    version: VERSION,
    savedAt: new Date().toISOString(),
    video, // { name, size, width, height, frameCount, fileFrameDuration }
    captureFps,
    calibration: drawing.calibration,
    annotations: drawing.annotations,
    review: drawing.review ?? null, // { reviewer, grade, summary, comments: [{ id, frame, text }] }
  };
}

// Lê o texto de um arquivo .json e confere se é mesmo uma análise nossa.
// Lança um erro com mensagem em português se não for.
export function parseAnalysis(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (data?.format !== FORMAT) throw new Error('Este arquivo não é uma análise do Kinovea Mobile.');
  if (data.version > VERSION) throw new Error('Esta análise foi feita numa versão mais nova do app. Atualize a página.');
  if (!Array.isArray(data.annotations)) throw new Error('A análise está incompleta (sem lista de desenhos).');
  return sanitizeAnalysis(data);
}

// --- Limpeza: um arquivo estragado ou editado à mão não pode travar o app ---
// Tudo o que não faz sentido é descartado em silêncio; o resto abre normalmente.

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isFrame = (value) => Number.isInteger(value) && value >= 0;
const isPoint = (p) => p && isNumber(p.x) && isNumber(p.y);
const cleanPoint = (p) => ({ x: p.x, y: p.y });
const text = (value, max = 2000) => (typeof value === 'string' ? value.slice(0, max) : '');

// Quantos pontos cada tipo de desenho precisa.
const POINTS = { line: 2, distance: 2, angle: 3, text: 1 };

function cleanAnnotation(a, index) {
  if (!a || typeof a !== 'object' || !isFrame(a.frame)) return null;
  const id = typeof a.id === 'string' && a.id ? a.id : `importado-${index}`;
  const points = Array.isArray(a.points) ? a.points : [];

  if (a.type in POINTS) {
    const needed = POINTS[a.type];
    if (points.length < needed || !points.slice(0, needed).every(isPoint)) return null;
    const clean = { id, type: a.type, frame: a.frame, points: points.slice(0, needed).map(cleanPoint) };
    if (a.type === 'text') {
      clean.text = text(a.text, 200);
      if (!clean.text) return null;
    }
    return clean;
  }
  if (a.type === 'trajectory') {
    const good = points.filter((p) => isPoint(p) && isFrame(p.frame)).map((p) => ({ x: p.x, y: p.y, frame: p.frame }));
    if (good.length < 2) return null;
    good.sort((m, n) => m.frame - n.frame);
    return { id, type: 'trajectory', frame: good[0].frame, points: good };
  }
  if (a.type === 'timer') {
    if (!isFrame(a.endFrame)) return null;
    return { id, type: 'timer', frame: Math.min(a.frame, a.endFrame), endFrame: Math.max(a.frame, a.endFrame), points: [] };
  }
  return null; // tipo desconhecido
}

function cleanCalibration(c) {
  if (!c || !isFrame(c.frame) || !isNumber(c.cm) || c.cm <= 0) return null;
  if (!Array.isArray(c.points) || c.points.length < 2 || !c.points.slice(0, 2).every(isPoint)) return null;
  const [a, b] = c.points;
  if (a.x === b.x && a.y === b.y) return null; // referência de tamanho zero
  return { frame: c.frame, points: [cleanPoint(a), cleanPoint(b)], cm: c.cm };
}

function cleanReview(r) {
  if (!r || typeof r !== 'object') return null;
  const grade = isNumber(r.grade) && r.grade >= 0 && r.grade <= 10 ? r.grade : null;
  const comments = (Array.isArray(r.comments) ? r.comments : [])
    .filter((c) => c && isFrame(c.frame) && Array.isArray(c.points) && isPoint(c.points[0]) && text(c.text))
    .map((c, i) => ({
      id: typeof c.id === 'string' && c.id ? c.id : `comentario-${i}`,
      frame: c.frame,
      points: [cleanPoint(c.points[0])],
      text: text(c.text, 500),
    }));
  return { reviewer: text(r.reviewer, 100), grade, summary: text(r.summary), comments };
}

export function sanitizeAnalysis(data) {
  const video = data.video && typeof data.video === 'object' ? data.video : {};
  return {
    format: FORMAT,
    version: VERSION,
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : new Date(0).toISOString(),
    video: {
      name: text(video.name, 300) || 'vídeo sem nome',
      size: isNumber(video.size) ? video.size : 0,
      width: isNumber(video.width) && video.width > 0 ? video.width : null,
      height: isNumber(video.height) && video.height > 0 ? video.height : null,
      frameCount: isFrame(video.frameCount) ? video.frameCount : null,
      fileFrameDuration: isNumber(video.fileFrameDuration) ? video.fileFrameDuration : null,
    },
    captureFps: isNumber(data.captureFps) && data.captureFps > 0 && data.captureFps <= 10000 ? data.captureFps : 240,
    calibration: cleanCalibration(data.calibration),
    annotations: data.annotations.map(cleanAnnotation).filter(Boolean),
    review: cleanReview(data.review),
  };
}

// Ajusta os pontos quando o vídeo tem outra resolução que o original
// (por exemplo, o WhatsApp diminuiu de 1080p para 720p). Devolve uma cópia.
export function scaleAnalysis(analysis, sx, sy) {
  const scale = (p) => ({ ...p, x: p.x * sx, y: p.y * sy });
  return {
    ...analysis,
    calibration: analysis.calibration && { ...analysis.calibration, points: analysis.calibration.points.map(scale) },
    annotations: analysis.annotations.map((a) => ({ ...a, points: a.points.map(scale) })),
    review: analysis.review && { ...analysis.review, comments: analysis.review.comments.map((c) => ({ ...c, points: c.points.map(scale) })) },
  };
}

// A análise de cada vídeo fica guardada no navegador, com uma chave feita do nome e do tamanho do arquivo.
// Assim, ao abrir o mesmo vídeo de novo, os desenhos voltam sozinhos.
export function storageKey(name, size) {
  return `kinovea-analysis:${name}:${size}`;
}

// Nome sugerido para o arquivo salvo: "salto.mp4" vira "salto.analise.json".
export function analysisFileName(videoName) {
  const base = videoName.replace(/\.[^.]+$/, '') || 'video';
  return `${base}.analise.json`;
}
