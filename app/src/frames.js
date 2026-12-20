// Contas de quadros e tempo, separadas da interface para ficarem fáceis de testar.
//
// Dois "relógios" diferentes aparecem num vídeo de câmera lenta:
// - o tempo do ARQUIVO: o celular grava a 240 fps, mas salva o vídeo para tocar a ~30 fps,
//   então cada quadro dura cerca de 1/30 s no arquivo (fileFrameDuration);
// - o tempo REAL: o que aconteceu na quadra. Cada quadro vale 1/fps de captura (1/240 s).

// Duração padrão de um quadro no arquivo, usada se não for possível medir.
export const DEFAULT_FILE_FRAME_DURATION = 1 / 30;

// Qual é o número do quadro (começando em 0) que aparece no tempo `mediaTime` do arquivo.
// O navegador informa o início do quadro (às vezes com pequeno erro de arredondamento),
// e nós posicionamos no meio dele. Somar 0,25 e arredondar para baixo acerta nos dois casos.
export function frameIndexAt(mediaTime, fileFrameDuration) {
  return Math.max(0, Math.floor(mediaTime / fileFrameDuration + 0.25));
}

// Em que tempo do arquivo devemos posicionar o vídeo para mostrar o quadro `index`.
// Miramos no MEIO do quadro: mirar no início dele pode cair no quadro anterior por
// arredondamento do navegador.
export function seekTimeForFrame(index, fileFrameDuration) {
  return (index + 0.5) * fileFrameDuration;
}

// Quantos quadros cabem no vídeo inteiro.
export function totalFrames(duration, fileFrameDuration) {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(1, Math.round(duration / fileFrameDuration));
}

// Tempo real (em segundos) desde o primeiro quadro até o quadro `index`.
export function realSeconds(index, captureFps) {
  return index / captureFps;
}

// Recebe vários intervalos medidos entre quadros e devolve a mediana.
// A mediana ignora medidas estranhas (um quadro atrasado, por exemplo) melhor que a média.
export function estimateFrameDuration(intervals) {
  const valid = intervals.filter((x) => x > 0.001 && x < 1).sort((a, b) => a - b);
  if (valid.length < 3) return DEFAULT_FILE_FRAME_DURATION;
  return valid[Math.floor(valid.length / 2)];
}

// Formata segundos no padrão brasileiro, com milissegundos: 0,125 s
export function formatSeconds(seconds) {
  return seconds.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' s';
}

// Formata milissegundos: 4,17 ms
export function formatMs(seconds) {
  return (seconds * 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ms';
}
