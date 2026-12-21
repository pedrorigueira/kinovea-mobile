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
  return data;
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
