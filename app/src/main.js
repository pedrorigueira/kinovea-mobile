// Kinovea Mobile: abrir um vídeo, avançar quadro a quadro (Fase 1),
// desenhar e medir (Fase 2) e revisar no PC arrastando os arquivos (plano B).
import '@fontsource-variable/figtree';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';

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
import { FORMAT, analysisFileName, buildAnalysis, parseAnalysis, storageKey } from './analysis.js';
import { fillIcons, icon } from './icons.js';

fillIcons();

// ---------------------------------------------------------------------------
// Elementos da página
// ---------------------------------------------------------------------------
const $ = (selector) => document.querySelector(selector);

const home = $('#home');
const homeNotice = $('#home-notice');
const recentSection = $('#recent');
const recentList = $('#recent-list');
const fileInput = $('#file-input');
const analysisInputs = document.querySelectorAll('.analysis-input');

const analysisScreen = $('#analysis');
const videoName = $('#video-name');
const videoMeta = $('#video-meta');
const video = $('#video');
const overlay = $('#overlay');
const toolHint = $('#tool-hint');
const undoButton = $('#undo');

const frameNumber = $('#frame-number');
const frameTotal = $('#frame-total');
const timeLabel = $('#time-label');
const intervalLabel = $('#interval-label');
const seek = $('#seek');
const speedButton = $('#speed');
const fpsChip = $('#fps-chip');
const playPause = $('#play-pause');
const toolButtons = document.querySelectorAll('.tool');

const backdrop = $('#sheet-backdrop');
const sheetFps = $('#sheet-fps');
const sheetAsk = $('#sheet-ask');
const sheetMore = $('#sheet-more');
const askLabel = $('#ask-label');
const askInput = $('#ask-input');
const askSuffix = $('#ask-suffix');
const showAllSwitch = $('#show-all');
const fpsStatus = $('#fps-status');
const toast = $('#toast');
const dropOverlay = $('#drop-overlay');

// requestVideoFrameCallback avisa exatamente qual quadro está na tela.
// Existe no Chrome (Android e PC) e no Safari 15.4 ou mais novo.
const hasFrameCallback = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

const SPEEDS = [1, 0.5, 0.25, 0.1];

const TOOL_HINTS = {
  line: 'Arraste, ou toque no início e no fim. Mostra a inclinação.',
  distance: 'Arraste, ou toque nas duas pontas.',
  angle: 'Toque em 3 pontos. O do meio é o vértice.',
  text: 'Toque onde o texto deve ficar.',
  calibration: 'Marque algo de tamanho conhecido, como uma trena ou um cone.',
};

const VIDEO_ERROR_HELP =
  'Vídeos HEVC (.mov do iPhone, .mp4 da Samsung) nem sempre abrem no computador. ' +
  'Use o Chrome atualizado ou, no Edge, instale as "Extensões de vídeo HEVC".';

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
const state = {
  fileFrameDuration: DEFAULT_FILE_FRAME_DURATION, // duração de um quadro no arquivo
  frameCount: 0,
  currentFrame: 0,
  captureFps: 240, // fps com que o vídeo foi gravado (o usuário confirma)
  speed: 0.25,
  objectUrl: null,
  listeningFrames: false,
  file: null, // { name, size } do vídeo aberto
  pendingAnalysis: null, // análise aberta antes do vídeo
};

// ---------------------------------------------------------------------------
// Avisos rápidos (toast)
// ---------------------------------------------------------------------------
let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 2600);
}

// ---------------------------------------------------------------------------
// Painéis que sobem de baixo (bottom sheets)
// ---------------------------------------------------------------------------
let openSheetElement = null;
let onSheetClose = null;

function openSheet(sheet, onClose) {
  closeSheet();
  openSheetElement = sheet;
  onSheetClose = onClose;
  backdropPressed = false;
  backdrop.hidden = false;
  sheet.hidden = false;
}

function closeSheet() {
  if (!openSheetElement) return;
  openSheetElement.hidden = true;
  backdrop.hidden = true;
  openSheetElement = null;
  const callback = onSheetClose;
  onSheetClose = null;
  if (callback) callback();
}

// Fecha ao tocar fora do painel. Só conta um toque que COMEÇOU no fundo escuro:
// o "clique" que o navegador gera ao terminar um desenho não pode fechar o painel recém-aberto.
let backdropPressed = false;
backdrop.addEventListener('pointerdown', () => (backdropPressed = true));
backdrop.addEventListener('click', () => {
  if (backdropPressed) closeSheet();
  backdropPressed = false;
});

// Pede um texto ou número num painel. Devolve null se a pessoa cancelar.
function askValue(label, type) {
  return new Promise((resolve) => {
    let answered = false;
    askLabel.textContent = type === 'number' ? 'Quanto mede a referência?' : label;
    askSuffix.textContent = type === 'number' ? 'cm' : '';
    askInput.value = '';
    askInput.inputMode = type === 'number' ? 'decimal' : 'text';
    askInput.placeholder = type === 'number' ? 'Ex.: 100' : 'Ex.: joelho direito';

    sheetAsk.onsubmit = (event) => {
      event.preventDefault();
      answered = true;
      const value = askInput.value.trim() || null;
      closeSheet();
      resolve(value);
    };
    $('#ask-cancel').onclick = closeSheet;
    openSheet(sheetAsk, () => {
      if (!answered) resolve(null);
    });
    askInput.focus();
  });
}

// Pergunta o fps de captura. É a informação mais importante para o tempo real.
function askCaptureFps() {
  for (const button of sheetFps.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.fps) === state.captureFps));
  }
  openSheet(sheetFps);
}

sheetFps.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-fps]');
  if (!button) return;
  setCaptureFps(Number(button.dataset.fps));
  closeSheet();
  showToast(`Gravado a ${state.captureFps} fps`);
  autosave();
});

function setCaptureFps(fps) {
  state.captureFps = fps;
  fpsChip.textContent = `${fps} fps`;
  fpsStatus.textContent = `Agora: ${fps} fps`;
  showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration));
}

// ---------------------------------------------------------------------------
// Desenhos
// ---------------------------------------------------------------------------
let lastCalibrationCm = null;

const annotator = createAnnotator({
  canvas: overlay,
  video,
  getFrame: () => state.currentFrame,
  askValue,
  onChange: (drawing) => {
    // Confirma a calibração com um aviso, e só na hora em que ela muda.
    const cm = drawing.calibration?.cm ?? null;
    if (cm !== null && cm !== lastCalibrationCm) showToast('Calibrado. As distâncias agora aparecem em cm.');
    lastCalibrationCm = cm;
    updateUndoButton();
    autosave();
  },
});

new ResizeObserver(() => annotator.resize()).observe(overlay);

function updateUndoButton() {
  undoButton.hidden = annotator.serialize().annotations.length === 0;
}

function selectTool(name) {
  for (const button of toolButtons) {
    const active = button.dataset.tool === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  annotator.setTool(name);
  toolHint.hidden = name === 'none';
  toolHint.textContent = TOOL_HINTS[name] ?? '';
}

for (const button of toolButtons) {
  button.addEventListener('click', () => selectTool(button.dataset.tool));
}

undoButton.addEventListener('click', () => annotator.undo());

// ---------------------------------------------------------------------------
// Quadros e reprodução
// ---------------------------------------------------------------------------
function showFrameAt(mediaTime) {
  if (!state.frameCount) return;
  state.currentFrame = Math.min(frameIndexAt(mediaTime, state.fileFrameDuration), state.frameCount - 1);
  frameNumber.textContent = String(state.currentFrame + 1);
  timeLabel.textContent = formatSeconds(realSeconds(state.currentFrame, state.captureFps));
  intervalLabel.textContent = formatMs(1 / state.captureFps);
  seek.value = String(state.currentFrame);
  annotator.redraw();
}

function onVideoFrame(_now, metadata) {
  showFrameAt(metadata.mediaTime);
  video.requestVideoFrameCallback(onVideoFrame);
}

function goToFrame(index) {
  const clamped = Math.max(0, Math.min(index, state.frameCount - 1));
  video.pause();
  video.currentTime = seekTimeForFrame(clamped, state.fileFrameDuration);
  showFrameAt(seekTimeForFrame(clamped, state.fileFrameDuration));
}

// Mede quanto dura um quadro no arquivo, tocando o começo do vídeo por meio segundo.
function measureFrameDuration() {
  return new Promise((resolve) => {
    if (!hasFrameCallback) {
      resolve(DEFAULT_FILE_FRAME_DURATION);
      return;
    }
    const intervals = [];
    let last = null;
    let done = false;

    function finish() {
      if (done) return;
      done = true;
      video.pause();
      resolve(estimateFrameDuration(intervals));
    }

    function collect(_now, metadata) {
      if (done) return;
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
    setTimeout(finish, 2000);
  });
}

function setPlayingUi(playing) {
  playPause.innerHTML = icon(playing ? 'pause' : 'play');
  playPause.setAttribute('aria-label', playing ? 'Pausar' : 'Tocar');
}

video.addEventListener('play', () => setPlayingUi(true));
video.addEventListener('pause', () => setPlayingUi(false));

if (!hasFrameCallback) {
  video.addEventListener('timeupdate', () => showFrameAt(video.currentTime));
  video.addEventListener('seeked', () => showFrameAt(video.currentTime));
}

playPause.addEventListener('click', () => {
  if (video.paused) {
    video.playbackRate = state.speed;
    video.play();
  } else {
    video.pause();
  }
});

$('#prev-frame').addEventListener('click', () => goToFrame(state.currentFrame - 1));
$('#next-frame').addEventListener('click', () => goToFrame(state.currentFrame + 1));
seek.addEventListener('input', () => goToFrame(Number(seek.value)));

// Velocidade: cada toque passa para a próxima (1x, 0,5x, 0,25x, 0,1x).
function formatSpeed(speed) {
  return `${speed.toLocaleString('pt-BR')}x`;
}

speedButton.addEventListener('click', () => {
  state.speed = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length];
  speedButton.textContent = formatSpeed(state.speed);
  video.playbackRate = state.speed;
});

fpsChip.addEventListener('click', askCaptureFps);

// ---------------------------------------------------------------------------
// Abrir vídeo
// ---------------------------------------------------------------------------
function showScreen(name) {
  home.hidden = name !== 'home';
  analysisScreen.hidden = name !== 'analysis';
}

async function openFile(file) {
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(file);
  state.file = { name: file.name, size: file.size };
  state.frameCount = 0;
  annotator.load(null);
  updateUndoButton();
  selectTool('none');
  video.src = state.objectUrl;

  videoName.textContent = file.name;
  videoMeta.textContent = 'Preparando o vídeo...';
  showScreen('analysis');

  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve;
    video.onerror = () => reject(new Error('Este navegador não conseguiu abrir o vídeo.'));
  });
  if (!video.videoWidth) throw new Error('Este navegador abriu o arquivo, mas não mostra a imagem do vídeo.');

  state.fileFrameDuration = await measureFrameDuration();
  state.frameCount = totalFrames(video.duration, state.fileFrameDuration);
  seek.max = String(state.frameCount - 1);
  frameTotal.textContent = String(state.frameCount);
  videoMeta.textContent = `${video.videoWidth}x${video.videoHeight}, ${state.frameCount} quadros`;

  // Recupera a análise: a que foi aberta antes do vídeo ou a guardada neste aparelho.
  let analysis = state.pendingAnalysis;
  state.pendingAnalysis = null;
  const saved = localStorage.getItem(storageKey(file.name, file.size));
  if (!analysis && saved) {
    try {
      analysis = parseAnalysis(saved);
    } catch {
      analysis = null;
    }
  }

  annotator.resize();
  if (hasFrameCallback && !state.listeningFrames) {
    state.listeningFrames = true;
    video.requestVideoFrameCallback(onVideoFrame);
  }
  goToFrame(0);

  if (analysis) {
    applyAnalysis(analysis);
    autosave();
    showToast(sameVideo(analysis) ? 'Análise recuperada' : `Análise de "${analysis.video?.name}" aplicada`);
  } else {
    setCaptureFps(state.captureFps);
    askCaptureFps(); // vídeo novo: confirma com quantos fps foi gravado
  }
}

async function openVideoFile(file) {
  try {
    await openFile(file);
  } catch (error) {
    state.file = null;
    showScreen('home');
    showHomeNotice(`${error.message} ${VIDEO_ERROR_HELP}`);
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (file) openVideoFile(file);
});

$('#back').addEventListener('click', () => {
  video.pause();
  closeSheet();
  renderRecent();
  homeNotice.hidden = true;
  showScreen('home');
});

function showHomeNotice(message) {
  homeNotice.textContent = message;
  homeNotice.hidden = false;
}

// ---------------------------------------------------------------------------
// Salvar e abrir análises
// ---------------------------------------------------------------------------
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
    captureFps: state.captureFps,
    drawing: annotator.serialize(),
  });
}

// Guarda no navegador a cada mudança (local-first: nada sai do aparelho).
function autosave() {
  if (!state.file || !state.frameCount) return;
  try {
    localStorage.setItem(storageKey(state.file.name, state.file.size), JSON.stringify(currentAnalysis()));
  } catch {
    showToast('Memória cheia. Use "Salvar" para baixar a análise.');
  }
}

function sameVideo(analysis) {
  return analysis.video?.name === state.file?.name && analysis.video?.size === state.file?.size;
}

function applyAnalysis(analysis) {
  if (analysis.captureFps) setCaptureFps(Number(analysis.captureFps));
  lastCalibrationCm = analysis.calibration?.cm ?? null; // não avisa "calibrado" ao abrir
  annotator.load(analysis);
  updateUndoButton();
  showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration));
}

// Baixa a análise como .json (no Android vai para Downloads), para mandar ao professor.
$('#save').addEventListener('click', () => {
  if (!state.file) return;
  const blob = new Blob([JSON.stringify(currentAnalysis(), null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = analysisFileName(state.file.name);
  link.click();
  URL.revokeObjectURL(link.href);
  showToast(`Salvo em Downloads: ${link.download}`);
});

async function openAnalysisFile(file) {
  let analysis;
  try {
    analysis = parseAnalysis(await file.text());
  } catch (error) {
    if (state.file) showToast(error.message);
    else showHomeNotice(error.message);
    return;
  }
  if (!state.file) {
    state.pendingAnalysis = analysis;
    showHomeNotice(`Análise carregada. Agora abra o vídeo "${analysis.video?.name}".`);
    return;
  }
  closeSheet();
  applyAnalysis(analysis);
  autosave();
  showToast(sameVideo(analysis) ? 'Análise aberta' : `Atenção: esta análise é do vídeo "${analysis.video?.name}"`);
}

for (const input of analysisInputs) {
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) openAnalysisFile(file);
  });
}

// ---------------------------------------------------------------------------
// Mais opções
// ---------------------------------------------------------------------------
$('#more').addEventListener('click', () => openSheet(sheetMore));
showAllSwitch.addEventListener('change', () => annotator.setShowAll(showAllSwitch.checked));
$('#change-fps').addEventListener('click', askCaptureFps);
$('#clear-frame').addEventListener('click', () => {
  annotator.clearFrame();
  closeSheet();
  showToast('Desenhos deste quadro apagados');
});

// ---------------------------------------------------------------------------
// Recentes: análises guardadas neste aparelho
// ---------------------------------------------------------------------------
function readRecent() {
  const items = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key.startsWith('kinovea-analysis:')) continue;
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (data?.format === FORMAT) items.push(data);
    } catch {
      // ignora registros estragados
    }
  }
  return items.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt))).slice(0, 5);
}

function describeRecent(item) {
  const count = item.annotations.length + (item.calibration ? 1 : 0);
  const when = new Date(item.savedAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
  return `${count} ${count === 1 ? 'marcação' : 'marcações'}, ${when}`;
}

function renderRecent() {
  const items = readRecent();
  recentSection.hidden = items.length === 0;
  recentList.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'list-row';
    button.innerHTML = `<span class="row-icon">${icon('clock')}</span><span class="row-text"><strong></strong><span></span></span>`;
    button.querySelector('strong').textContent = item.video.name;
    button.querySelector('.row-text span').textContent = describeRecent(item);
    // O vídeo não fica guardado: pedimos para escolher de novo, e os desenhos voltam sozinhos.
    button.addEventListener('click', () => {
      showHomeNotice(`Escolha o vídeo "${item.video.name}" na galeria. Os desenhos voltam sozinhos.`);
      fileInput.click();
    });
    li.append(button);
    recentList.append(li);
  }
}

renderRecent();

// ---------------------------------------------------------------------------
// Arrastar e soltar arquivos (PC)
// ---------------------------------------------------------------------------
const isAnalysisFile = (file) => file.name.toLowerCase().endsWith('.json');
const isVideoFile = (file) => file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|3gp)$/i.test(file.name);

let dragDepth = 0;
document.addEventListener('dragenter', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  dragDepth++;
  dropOverlay.hidden = false;
});
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.hidden = true;
});
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', async (event) => {
  event.preventDefault();
  dragDepth = 0;
  dropOverlay.hidden = true;
  const files = [...event.dataTransfer.files];
  const videoFile = files.find(isVideoFile);
  const analysisFile = files.find(isAnalysisFile);
  if (analysisFile && videoFile) state.file = null; // a análise espera o vídeo novo
  if (analysisFile) await openAnalysisFile(analysisFile);
  if (videoFile) await openVideoFile(videoFile);
  if (!videoFile && !analysisFile) showHomeNotice('Arraste um vídeo ou um arquivo .analise.json.');
});

// ---------------------------------------------------------------------------
// Teclado (PC)
// ---------------------------------------------------------------------------
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (openSheetElement) closeSheet();
    else annotator.cancelDraft();
    return;
  }
  if (analysisScreen.hidden || openSheetElement || event.target.tagName === 'INPUT') return;
  if ((event.ctrlKey || event.metaKey) && event.key === 'z') {
    event.preventDefault();
    annotator.undo();
  } else if (event.key === 'ArrowRight') goToFrame(state.currentFrame + 1);
  else if (event.key === 'ArrowLeft') goToFrame(state.currentFrame - 1);
  else if (event.key === ' ') {
    event.preventDefault();
    playPause.click();
  }
});

// ---------------------------------------------------------------------------
// PWA: guarda o app para abrir sem internet (só em localhost ou HTTPS)
// ---------------------------------------------------------------------------
if ('serviceWorker' in navigator && window.isSecureContext && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js');
}
