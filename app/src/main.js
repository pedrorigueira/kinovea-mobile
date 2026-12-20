// Player: abrir um vídeo, tocar em câmera lenta, avançar quadro a quadro (Fase 1)
// e desenhar e medir sobre o quadro (Fase 2).
import {
  DEFAULT_FILE_FRAME_DURATION,
  estimateFrameDuration,
  formatMs,
  formatSeconds,
  frameIndexAt,
  realSeconds,
  seekTimeForFrame,
  totalFrames,
} from './frames.js';
import { createAnnotator } from './annotations.js';
import { analysisFileName, buildAnalysis, parseAnalysis, storageKey } from './analysis.js';

// --- Elementos da página ---
const fileInput = document.querySelector('#file-input');
const emptyState = document.querySelector('#empty-state');
const player = document.querySelector('#player');
const video = document.querySelector('#video');
const seek = document.querySelector('#seek');
const frameLabel = document.querySelector('#frame-label');
const timeLabel = document.querySelector('#time-label');
const intervalLabel = document.querySelector('#interval-label');
const fileInfo = document.querySelector('#file-info');
const playPause = document.querySelector('#play-pause');
const prevFrame = document.querySelector('#prev-frame');
const nextFrame = document.querySelector('#next-frame');
const speed = document.querySelector('#speed');
const captureFpsSelect = document.querySelector('#capture-fps');
const overlay = document.querySelector('#overlay');
const toolButtons = document.querySelectorAll('.tool');
const toolHint = document.querySelector('#tool-hint');
const askPanel = document.querySelector('#ask-panel');
const askLabel = document.querySelector('#ask-label');
const askInput = document.querySelector('#ask-input');
const askCancel = document.querySelector('#ask-cancel');
const undoButton = document.querySelector('#undo');
const clearFrameButton = document.querySelector('#clear-frame');
const showAllCheck = document.querySelector('#show-all');
const saveButton = document.querySelector('#save-analysis');
const analysisInput = document.querySelector('#analysis-input');
const saveInfo = document.querySelector('#save-info');
const emptyInfo = document.querySelector('#empty-info');
const dropOverlay = document.querySelector('#drop-overlay');

// Mensagem para quando o navegador não toca o vídeo (comum com HEVC no PC).
const VIDEO_ERROR_HELP =
  'Vídeos HEVC (.mov do iPhone, .mp4 da Samsung) nem sempre tocam no PC. ' +
  'Use o Chrome atualizado; no Edge, instale as "Extensões de vídeo HEVC" da Microsoft Store.';

// requestVideoFrameCallback avisa exatamente qual quadro está na tela.
// Existe no Chrome (Android e PC) e no Safari 15.4 ou mais novo.
const hasFrameCallback = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

// --- Estado do player ---
const state = {
  fileFrameDuration: DEFAULT_FILE_FRAME_DURATION, // duração de um quadro no arquivo
  frameCount: 0, // total de quadros do vídeo
  currentFrame: 0, // quadro que está na tela
  objectUrl: null, // endereço local do arquivo aberto
  listeningFrames: false, // já pedimos ao navegador para avisar a cada quadro?
  file: null, // arquivo de vídeo aberto (nome e tamanho identificam a análise)
  pendingAnalysis: null, // análise aberta antes do vídeo (no PC, o professor pode arrastar os dois)
};

// Dicas que aparecem embaixo da barra de ferramentas.
const TOOL_HINTS = {
  none: 'Escolha uma ferramenta para desenhar sobre o quadro.',
  line: 'Linha: arraste, ou toque no início e no fim. Mostra a inclinação em relação à horizontal.',
  distance: 'Distância: arraste, ou toque nas duas pontas. Calibre antes para ver em cm.',
  angle: 'Ângulo: toque em 3 pontos, com o vértice no meio (ex.: quadril, joelho, tornozelo).',
  text: 'Texto: toque onde o texto deve ficar.',
  calibration: 'Calibrar: marque algo de tamanho conhecido (trena, cone, linha da quadra) e digite a medida.',
};

// Pede um valor numa caixa da própria página (texto ou número). Devolve null se cancelar.
function askValue(label, type) {
  return new Promise((resolve) => {
    askLabel.textContent = label;
    askInput.value = '';
    askInput.inputMode = type === 'number' ? 'decimal' : 'text';
    askPanel.hidden = false;
    askInput.focus();

    function close(value) {
      askPanel.hidden = true;
      askPanel.onsubmit = null;
      askCancel.onclick = null;
      resolve(value);
    }
    askPanel.onsubmit = (event) => {
      event.preventDefault();
      close(askInput.value.trim() || null);
    };
    askCancel.onclick = () => close(null);
  });
}

// Guarda a análise no navegador sempre que algo muda (modo local-first: nada sai do aparelho).
function autosave() {
  if (!state.file) return;
  try {
    localStorage.setItem(storageKey(state.file.name, state.file.size), JSON.stringify(currentAnalysis()));
    saveInfo.textContent = 'Análise guardada neste aparelho.';
  } catch {
    saveInfo.textContent = 'Não foi possível guardar a análise no aparelho (memória cheia?). Use "Salvar análise".';
  }
}

function currentAnalysis() {
  return buildAnalysis({
    video: {
      name: state.file.name,
      size: state.file.size,
      width: video.videoWidth,
      height: video.videoHeight,
      frameCount: state.frameCount,
      fileFrameDuration: state.fileFrameDuration,
    },
    captureFps: captureFps(),
    drawing: annotator.serialize(),
  });
}

const annotator = createAnnotator({
  canvas: overlay,
  video,
  getFrame: () => state.currentFrame,
  askValue,
  onChange: autosave,
});

// Quando a área do vídeo muda de tamanho (girar o celular, redimensionar a janela), ajusta o canvas.
new ResizeObserver(() => annotator.resize()).observe(overlay);

function captureFps() {
  return Number(captureFpsSelect.value);
}

// Atualiza os números na tela a partir do tempo do quadro mostrado.
function showFrameAt(mediaTime) {
  state.currentFrame = Math.min(frameIndexAt(mediaTime, state.fileFrameDuration), state.frameCount - 1);
  const fps = captureFps();
  frameLabel.textContent = `${state.currentFrame + 1} / ${state.frameCount}`;
  timeLabel.textContent = formatSeconds(realSeconds(state.currentFrame, fps));
  intervalLabel.textContent = formatMs(1 / fps);
  seek.value = String(state.currentFrame);
  annotator.redraw(); // mostra os desenhos do quadro atual
}

// Enquanto o vídeo toca, cada quadro novo chama esta função.
function onVideoFrame(_now, metadata) {
  showFrameAt(metadata.mediaTime);
  video.requestVideoFrameCallback(onVideoFrame);
}

// Vai até um quadro específico.
function goToFrame(index) {
  const clamped = Math.max(0, Math.min(index, state.frameCount - 1));
  video.pause();
  video.currentTime = seekTimeForFrame(clamped, state.fileFrameDuration);
  // Mostra o número já, para a resposta ao toque ser imediata.
  // O callback de quadro corrige com o tempo exato quando o quadro aparecer.
  showFrameAt(seekTimeForFrame(clamped, state.fileFrameDuration));
}

// Mede quanto dura um quadro no arquivo, tocando o começo do vídeo por meio segundo.
// Vídeos de celular podem ter taxa variável, então medimos em vez de confiar nos metadados.
function measureFrameDuration() {
  return new Promise((resolve) => {
    if (!hasFrameCallback) {
      resolve(DEFAULT_FILE_FRAME_DURATION);
      return;
    }
    const intervals = [];
    let last = null;

    function finish() {
      video.pause();
      resolve(estimateFrameDuration(intervals));
    }

    function collect(_now, metadata) {
      // Só conta quando o navegador mostrou exatamente um quadro a mais que antes.
      if (last && metadata.presentedFrames === last.presentedFrames + 1) {
        intervals.push(metadata.mediaTime - last.mediaTime);
      }
      last = metadata;
      if (intervals.length >= 15 || video.ended) finish();
      else video.requestVideoFrameCallback(collect);
    }

    video.playbackRate = 1;
    video.requestVideoFrameCallback(collect);
    video.play().catch(finish);
    // Garantia: se algo travar, para depois de 2 segundos.
    setTimeout(() => {
      if (!video.paused) finish();
    }, 2000);
  });
}

async function openFile(file) {
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(file);
  video.src = state.objectUrl;

  state.file = { name: file.name, size: file.size };
  annotator.load(null); // limpa os desenhos do vídeo anterior
  emptyState.hidden = true;
  player.hidden = false;
  fileInfo.textContent = `${file.name} · ${(file.size / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB · medindo quadros...`;

  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve;
    video.onerror = () => reject(new Error('O navegador não conseguiu abrir este vídeo.'));
  });
  // Alguns navegadores abrem o arquivo, mas só o áudio: sem largura, não há imagem.
  if (!video.videoWidth) throw new Error('O navegador abriu o arquivo, mas não consegue mostrar a imagem deste vídeo.');

  state.fileFrameDuration = await measureFrameDuration();
  state.frameCount = totalFrames(video.duration, state.fileFrameDuration);
  seek.max = String(state.frameCount - 1);

  const fileFps = 1 / state.fileFrameDuration;
  fileInfo.textContent =
    `${file.name} · ${video.videoWidth}x${video.videoHeight} · ` +
    `${fileFps.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} fps no arquivo · ` +
    `${state.frameCount} quadros`;

  // Se uma análise foi aberta antes do vídeo, usa ela.
  // Senão, se este vídeo já foi analisado neste aparelho, recupera os desenhos.
  const saved = localStorage.getItem(storageKey(file.name, file.size));
  if (state.pendingAnalysis) {
    applyAnalysis(state.pendingAnalysis);
    autosave();
    saveInfo.textContent = analysisMatchMessage(state.pendingAnalysis);
    state.pendingAnalysis = null;
  } else if (saved) {
    try {
      applyAnalysis(parseAnalysis(saved));
      saveInfo.textContent = 'Análise anterior deste vídeo recuperada.';
    } catch {
      saveInfo.textContent = '';
    }
  } else {
    saveInfo.textContent = '';
  }

  annotator.resize();
  video.playbackRate = Number(speed.value);
  if (hasFrameCallback && !state.listeningFrames) {
    state.listeningFrames = true;
    video.requestVideoFrameCallback(onVideoFrame);
  }
  goToFrame(0);
}

// --- Eventos ---
// Abre um vídeo e mostra o erro de forma clara se não der.
async function openVideoFile(file) {
  try {
    await openFile(file);
  } catch (error) {
    state.file = null;
    player.hidden = true;
    emptyState.hidden = false;
    emptyInfo.textContent = `${error.message} ${VIDEO_ERROR_HELP}`;
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = ''; // permite abrir o mesmo arquivo de novo
  if (file) openVideoFile(file);
});

playPause.addEventListener('click', () => {
  if (video.paused) {
    video.playbackRate = Number(speed.value);
    video.play();
  } else {
    video.pause();
  }
});

video.addEventListener('play', () => (playPause.textContent = 'Pausar'));
video.addEventListener('pause', () => (playPause.textContent = 'Tocar'));

// Sem requestVideoFrameCallback, usamos o evento de tempo (menos preciso).
if (!hasFrameCallback) {
  video.addEventListener('timeupdate', () => showFrameAt(video.currentTime));
  video.addEventListener('seeked', () => showFrameAt(video.currentTime));
}

prevFrame.addEventListener('click', () => goToFrame(state.currentFrame - 1));
nextFrame.addEventListener('click', () => goToFrame(state.currentFrame + 1));
seek.addEventListener('input', () => goToFrame(Number(seek.value)));

speed.addEventListener('change', () => {
  video.playbackRate = Number(speed.value);
});

captureFpsSelect.addEventListener('change', () => {
  showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration));
  autosave();
});

// --- Fase 2: ferramentas de desenho ---
for (const button of toolButtons) {
  button.addEventListener('click', () => {
    for (const other of toolButtons) other.classList.toggle('active', other === button);
    annotator.setTool(button.dataset.tool);
    toolHint.textContent = TOOL_HINTS[button.dataset.tool];
  });
}

undoButton.addEventListener('click', () => annotator.undo());
clearFrameButton.addEventListener('click', () => annotator.clearFrame());
showAllCheck.addEventListener('change', () => annotator.setShowAll(showAllCheck.checked));

// Coloca na tela uma análise lida de arquivo ou do armazenamento do navegador.
function applyAnalysis(analysis) {
  if (analysis.captureFps) {
    const value = String(analysis.captureFps);
    // Se o fps salvo não estiver na lista, adiciona como opção.
    if (![...captureFpsSelect.options].some((o) => o.value === value)) {
      captureFpsSelect.add(new Option(value, value));
    }
    captureFpsSelect.value = value;
  }
  annotator.load(analysis);
  showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration));
}

// Baixa a análise como arquivo .json (no Android vai para a pasta Downloads).
// Esse arquivo pode ser mandado ao professor por WhatsApp, Drive ou e-mail.
saveButton.addEventListener('click', () => {
  if (!state.file) return;
  const blob = new Blob([JSON.stringify(currentAnalysis(), null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = analysisFileName(state.file.name);
  link.click();
  URL.revokeObjectURL(link.href);
  saveInfo.textContent = `Análise salva como ${link.download}.`;
});

function analysisMatchMessage(analysis) {
  const sameVideo = analysis.video?.name === state.file?.name && analysis.video?.size === state.file?.size;
  return sameVideo
    ? 'Análise aberta.'
    : `Análise aberta, mas ela foi feita no vídeo "${analysis.video?.name}". Os desenhos podem não bater.`;
}

// Abre um arquivo .analise.json. Se ainda não há vídeo aberto, guarda e espera o vídeo.
async function openAnalysisFile(file) {
  let analysis;
  try {
    analysis = parseAnalysis(await file.text());
  } catch (error) {
    (state.file ? saveInfo : emptyInfo).textContent = error.message;
    return;
  }
  if (!state.file) {
    state.pendingAnalysis = analysis;
    emptyInfo.textContent = `Análise carregada. Agora abra ou arraste o vídeo "${analysis.video?.name}".`;
    return;
  }
  applyAnalysis(analysis);
  autosave();
  saveInfo.textContent = analysisMatchMessage(analysis);
}

analysisInput.addEventListener('change', () => {
  const file = analysisInput.files[0];
  analysisInput.value = ''; // permite abrir o mesmo arquivo de novo
  if (file) openAnalysisFile(file);
});

// --- Arrastar e soltar arquivos (no PC) ---
// O professor recebe o vídeo e o .analise.json do aluno e arrasta os dois para a página.
function isAnalysisFile(file) {
  return file.name.toLowerCase().endsWith('.json');
}

function isVideoFile(file) {
  return file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/i.test(file.name);
}

let dragDepth = 0; // conta entradas e saídas, porque o evento dispara em cada elemento filho
document.addEventListener('dragenter', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  dragDepth++;
  dropOverlay.hidden = false;
});
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.hidden = true;
});
document.addEventListener('dragover', (event) => event.preventDefault()); // sem isso o navegador abre o arquivo
document.addEventListener('drop', async (event) => {
  event.preventDefault();
  dragDepth = 0;
  dropOverlay.hidden = true;
  const files = [...event.dataTransfer.files];
  const videoFile = files.find(isVideoFile);
  const analysisFile = files.find(isAnalysisFile);
  // A análise primeiro: se o vídeo vier junto, ela fica esperando e é aplicada quando ele abrir.
  if (analysisFile && videoFile) state.file = null;
  if (analysisFile) await openAnalysisFile(analysisFile);
  if (videoFile) await openVideoFile(videoFile);
  if (!videoFile && !analysisFile) emptyInfo.textContent = 'Arraste um vídeo ou um arquivo .analise.json.';
});

// Atalhos de teclado para quando o app estiver aberto no PC.
document.addEventListener('keydown', (event) => {
  if (player.hidden || ['SELECT', 'INPUT'].includes(event.target.tagName)) return;
  if ((event.ctrlKey || event.metaKey) && event.key === 'z') {
    event.preventDefault();
    annotator.undo();
  } else if (event.key === 'Escape') annotator.cancelDraft();
  else if (event.key === 'ArrowRight') goToFrame(state.currentFrame + 1);
  else if (event.key === 'ArrowLeft') goToFrame(state.currentFrame - 1);
  else if (event.key === ' ') {
    event.preventDefault();
    playPause.click();
  }
});

// --- PWA: guarda o app no aparelho para abrir sem internet ---
// Só funciona em localhost ou HTTPS. Pela rede Wi-Fi (http://192.168...) é ignorado.
if ('serviceWorker' in navigator && window.isSecureContext && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js');
}
