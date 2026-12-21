// Kinovea Mobile: abrir um vídeo, avançar quadro a quadro (Fase 1),
// desenhar e medir (Fase 2), revisar no PC arrastando os arquivos (plano B)
// e, na Fase 4, trajetória com velocidade, cronômetro, lista de marcações, planilha e modo avaliador.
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
import { analysisFileName, buildAnalysis, parseAnalysis, scaleAnalysis, storageKey } from './analysis.js';
import { fillIcons, icon } from './icons.js';
import { describeMarks } from './summary.js';
import { analysisToCsv } from './export.js';
import { jumpHeightCm, secondsBetween } from './kinematics.js';
import { checkPassword } from './password.js';

// Hash da senha do avaliador, colocado aqui pelo vite.config.js na hora de compilar.
// eslint-disable-next-line no-undef
const REVIEWER_PASSWORD_HASH = __REVIEWER_PASSWORD_HASH__;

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
const sheetMarks = $('#sheet-marks');
const sheetReview = $('#sheet-review');
const stageActions = $('#stage-actions');
const stageStep = $('#stage-step');
const stageAction = $('#stage-action');
const reviewerScreen = $('#reviewer');
const reviewerNotice = $('#reviewer-notice');
const sheetPassword = $('#sheet-password');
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
// Na trajetória, quantos quadros o vídeo avança depois de cada toque.
const TRAJECTORY_STEPS = [1, 2, 4, 8];

const TOOL_HINTS = {
  none: 'Arraste um ponto para corrigir um desenho.',
  trajectory: 'Toque na parte do corpo que quer seguir. O vídeo avança sozinho para o próximo ponto.',
  timer: 'Vá até o início do movimento e toque em "Marcar início".',
  comment: 'Toque onde o comentário deve ficar.',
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
  tool: 'none',
  trajectoryStep: 4,
  draft: null, // desenho em andamento que pede botão no vídeo (trajetória ou cronômetro)
  // Avaliador liberado? Guardamos o hash da senha usada: se a senha mudar, pede de novo.
  reviewMode: localStorage.getItem('kinovea-reviewer-unlocked') === REVIEWER_PASSWORD_HASH,
  reviewer: localStorage.getItem('kinovea-reviewer') || '', // nome do avaliador
  loadId: 0, // aumenta a cada vídeo aberto (ver openFile)
  startScreen: 'home', // tela para onde o "voltar" leva: 'home' ou 'reviewer'
};

// ---------------------------------------------------------------------------
// Avisos rápidos (toast)
// ---------------------------------------------------------------------------
let toastTimer;
// Avisos longos ficam mais tempo na tela (cerca de 1 segundo a cada 15 letras).
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), Math.min(9000, Math.max(2600, message.length * 65)));
}

// Pergunta "tem certeza?" num painel. Devolve true se a pessoa confirmar.
function confirmAction({ title, text, confirmLabel }) {
  return new Promise((resolve) => {
    let answered = false;
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-ok').textContent = confirmLabel;
    $('#confirm-ok').onclick = () => {
      answered = true;
      closeSheet();
      resolve(true);
    };
    $('#confirm-cancel').onclick = closeSheet;
    openSheet($('#sheet-confirm'), () => {
      if (!answered) resolve(false);
    });
  });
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
// Exemplo: askValue({ title: 'Quanto mede?', type: 'number', placeholder: 'Ex.: 100', suffix: 'cm' })
function askValue({ title, type = 'text', placeholder = '', suffix = '', value = '' }) {
  return new Promise((resolve) => {
    let answered = false;
    askLabel.textContent = title;
    askSuffix.textContent = suffix;
    askInput.value = value;
    askInput.inputMode = type === 'number' ? 'decimal' : 'text';
    askInput.placeholder = placeholder;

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
  getFps: () => state.captureFps,
  getReviewer: () => state.reviewer,
  askValue,
  notify: showToast,
  onDraft: (draft) => {
    state.draft = draft;
    renderStageActions();
    updateUndoButton();
  },
  // Depois de cada ponto da trajetória, avança para o próximo quadro a marcar.
  onTrajectoryPoint: () => {
    if (state.currentFrame >= state.frameCount - 1) {
      showToast('Fim do vídeo. Toque em "Concluir trajetória".');
      return;
    }
    goToFrame(state.currentFrame + state.trajectoryStep);
  },
  onTimer: (timer) => {
    const seconds = secondsBetween(timer.frame, timer.endFrame, state.captureFps);
    const jump = jumpHeightCm(seconds).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    // Tempos de voo de salto costumam passar de 0,2 s; abaixo disso a altura não ajuda.
    showToast(seconds >= 0.2 ? `${formatSeconds(seconds)}. Se foi um salto, ${jump} cm de altura.` : `Cronômetro: ${formatSeconds(seconds)}`);
  },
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
  undoButton.hidden = !annotator.canUndo();
}

function selectTool(name) {
  for (const button of toolButtons) {
    const active = button.dataset.tool === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    if (active) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  state.tool = name;
  annotator.setTool(name);
  // Em "Navegar" a dica só aparece quando há algo para arrastar.
  const hasDrawings = annotator.serialize().annotations.length > 0;
  toolHint.hidden = name === 'none' && !hasDrawings;
  toolHint.textContent = TOOL_HINTS[name] ?? '';
  renderStageActions();
}

// Botões em cima do vídeo para a trajetória ("Concluir") e o cronômetro ("Marcar início/fim").
function renderStageActions() {
  const draft = state.draft;
  stageActions.hidden = state.tool !== 'trajectory' && state.tool !== 'timer';
  stageStep.hidden = state.tool !== 'trajectory';
  stageStep.textContent = state.trajectoryStep === 1 ? 'Pula 1 quadro' : `Pula ${state.trajectoryStep} quadros`;

  if (state.tool === 'trajectory') {
    const count = draft?.type === 'trajectory' ? draft.count : 0;
    stageAction.hidden = count === 0;
    stageAction.disabled = count < 2;
    stageAction.textContent = count < 2 ? 'Marque mais um ponto' : `Concluir trajetória (${count} pontos)`;
    toolHint.textContent = count === 0 ? TOOL_HINTS.trajectory : 'Continue tocando no mesmo ponto do corpo a cada quadro.';
  } else if (state.tool === 'timer') {
    const running = draft?.type === 'timer';
    stageAction.hidden = false;
    stageAction.disabled = false;
    stageAction.textContent = running ? 'Marcar fim' : 'Marcar início';
    toolHint.textContent = running
      ? `Início no quadro ${draft.start + 1}. Vá até o fim do movimento e toque em "Marcar fim".`
      : TOOL_HINTS.timer;
  }
}

stageStep.addEventListener('click', () => {
  const index = TRAJECTORY_STEPS.indexOf(state.trajectoryStep);
  state.trajectoryStep = TRAJECTORY_STEPS[(index + 1) % TRAJECTORY_STEPS.length];
  renderStageActions();
});

stageAction.addEventListener('click', () => {
  if (state.tool === 'trajectory') {
    annotator.finishTrajectory();
    showToast('Trajetória salva. Veja a velocidade em Marcações.');
  } else if (state.tool === 'timer') {
    annotator.markTimer();
  }
});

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
  if (!state.frameCount) return; // o vídeo ainda está carregando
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
  reviewerScreen.hidden = name !== 'reviewer';
  analysisScreen.hidden = name !== 'analysis';
  window.scrollTo(0, 0);
}

async function openFile(file) {
  annotator.finishTrajectory(); // guarda a trajetória em andamento do vídeo anterior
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

  // Se a pessoa abrir outro vídeo antes deste terminar de carregar, este carregamento para.
  const loadId = ++state.loadId;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('O vídeo demorou demais para abrir.')), 20000);
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Este navegador não conseguiu abrir o vídeo.'));
    };
  });
  if (loadId !== state.loadId) return;
  if (!video.videoWidth) throw new Error('Este navegador abriu o arquivo, mas não mostra a imagem do vídeo.');

  state.fileFrameDuration = await measureFrameDuration();
  if (loadId !== state.loadId) return;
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
    const warning = applyAnalysis(analysis);
    autosave();
    showToast(warning || (sameVideo(analysis) ? 'Análise recuperada' : `Análise de "${analysis.video.name}" aplicada`));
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
    video.removeAttribute('src'); // para de tentar tocar o arquivo que falhou
    video.load();
    showScreen(state.startScreen);
    showHomeNotice(`${error.message} ${VIDEO_ERROR_HELP}`);
  }
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (file) openVideoFile(file);
});

$('#back').addEventListener('click', () => {
  annotator.finishTrajectory(); // uma trajetória em andamento não se perde ao sair
  video.pause();
  closeSheet();
  renderRecent();
  renderReviewerList();
  homeNotice.hidden = true;
  reviewerNotice.hidden = true;
  showScreen(state.startScreen);
});

// Aviso na tela de início (ou na área do avaliador, se é dela que a pessoa veio).
function showHomeNotice(message) {
  const notice = state.startScreen === 'reviewer' ? reviewerNotice : homeNotice;
  notice.textContent = message;
  notice.hidden = false;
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

// Aplica uma análise ao vídeo aberto. Devolve um aviso (texto) se algo não bate, ou ''.
function applyAnalysis(analysis) {
  const warnings = [];
  const original = analysis.video;

  // Outra resolução (o WhatsApp costuma diminuir o vídeo): ajusta os pontos.
  if (original.width && original.height && video.videoWidth && original.width !== video.videoWidth) {
    analysis = scaleAnalysis(analysis, video.videoWidth / original.width, video.videoHeight / original.height);
    warnings.push(`O vídeo está em ${video.videoWidth}x${video.videoHeight} e o original era ${original.width}x${original.height}. As marcações foram ajustadas.`);
  }
  // Quantidade de quadros diferente: o vídeo foi recomprimido e pode ter perdido quadros.
  if (original.frameCount && Math.abs(original.frameCount - state.frameCount) > 2) {
    warnings.push(
      `Este vídeo tem ${state.frameCount} quadros e o original tinha ${original.frameCount}. ` +
        'Ele pode ter sido comprimido: peça para mandar como documento, não como vídeo.',
    );
  }

  setCaptureFps(analysis.captureFps);
  lastCalibrationCm = analysis.calibration?.cm ?? null; // não avisa "calibrado" ao abrir
  annotator.load(analysis);
  updateUndoButton();
  showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration));
  return warnings.join(' ');
}

// Há algo marcado no vídeo aberto? (para não apagar trabalho sem perguntar)
function hasWork() {
  const drawing = annotator.serialize();
  return drawing.annotations.length > 0 || Boolean(drawing.calibration) || hasReviewContent(drawing.review) || (drawing.review?.comments.length ?? 0) > 0;
}

// Baixa a análise como .json (no Android vai para Downloads), para mandar ao professor.
function downloadFile(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$('#save').addEventListener('click', () => {
  if (!state.file) return;
  annotator.finishTrajectory(); // uma trajetória em andamento também vai para o arquivo
  const name = analysisFileName(state.file.name);
  downloadFile(new Blob([JSON.stringify(currentAnalysis(), null, 2)], { type: 'application/json' }), name);
  showToast(`Salvo em Downloads: ${name}`);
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
  if (
    hasWork() &&
    !(await confirmAction({
      title: 'Trocar as marcações?',
      text: 'As marcações deste vídeo serão substituídas pelas do arquivo. Se quiser guardar as atuais, cancele e toque em Salvar antes.',
      confirmLabel: 'Trocar',
    }))
  ) {
    return;
  }
  const warning = applyAnalysis(analysis);
  autosave();
  showToast(warning || (sameVideo(analysis) ? 'Análise aberta' : `Atenção: esta análise é do vídeo "${analysis.video.name}"`));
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
  const count = annotator.clearFrame();
  closeSheet();
  showToast(count ? 'Desenhos deste quadro apagados. Para voltar, toque em desfazer.' : 'Não há desenhos neste quadro.');
});

// ---------------------------------------------------------------------------
// Marcações: lista de tudo o que foi medido, com a avaliação no topo
// ---------------------------------------------------------------------------
const MARK_ICONS = {
  angle: 'angle',
  line: 'line',
  distance: 'distance',
  text: 'text',
  calibration: 'calibrate',
  timer: 'timer',
  trajectory: 'trajectory',
  comment: 'comment',
};

// Nota abaixo de 6 aparece em vermelho; de 6 para cima, na cor do app.
function isLowGrade(grade) {
  return grade !== null && grade !== undefined && grade < 6;
}

function formatGrade(grade) {
  return grade.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function hasReviewContent(review) {
  if (!review) return false;
  const hasGrade = review.grade !== null && review.grade !== undefined;
  return hasGrade || Boolean(review.summary);
}

function renderMarks() {
  const analysis = currentAnalysis();
  const marks = describeMarks(analysis);
  const list = $('#marks-list');
  list.innerHTML = '';
  $('#marks-empty').hidden = marks.length > 0;
  $('#export-csv').hidden = marks.length === 0 && !hasReviewContent(analysis.review);

  for (const mark of marks) {
    const li = document.createElement('li');
    li.className = 'mark-row';
    li.innerHTML =
      `<button class="list-row mark-go"><span class="row-icon mark-${mark.type}">${icon(MARK_ICONS[mark.type])}</span>` +
      '<span class="row-text"><strong></strong><span></span></span><span class="mark-value"></span></button>' +
      `<button class="icon-button mark-delete" aria-label="Apagar">${icon('trash')}</button>`;
    li.querySelector('strong').textContent = mark.title;
    li.querySelector('.row-text span').textContent = mark.detail;
    li.querySelector('.mark-value').textContent = mark.value;
    // Tocar na linha leva ao quadro da marcação.
    li.querySelector('.mark-go').addEventListener('click', () => {
      closeSheet();
      goToFrame(mark.frame);
    });
    li.querySelector('.mark-delete').addEventListener('click', () => {
      annotator.remove(mark.id);
      renderMarks();
      showToast('Marcação apagada. Para voltar, toque em desfazer.');
    });
    list.append(li);
  }

  // Avaliação: aparece para o aluno quando o professor manda a análise de volta.
  const review = analysis.review;
  const showReview = hasReviewContent(review);
  $('#review-card').hidden = !showReview;
  $('#review-card').classList.toggle('is-low', showReview && isLowGrade(review.grade));
  if (showReview) {
    const hasGrade = review.grade !== null && review.grade !== undefined;
    $('#review-title').textContent = 'Avaliação';
    $('#review-reviewer').textContent = review.reviewer ? `Por ${review.reviewer}` : 'Avaliador sem nome';
    $('#review-grade').textContent = hasGrade ? formatGrade(review.grade) : '';
    $('#review-grade').hidden = !hasGrade;
    $('#review-summary').textContent = review.summary || '';
    $('#review-summary').hidden = !review.summary;
  }
  $('#edit-review').hidden = !state.reviewMode;
  $('#edit-review strong').textContent = showReview ? 'Editar nota e parecer' : 'Dar nota e parecer';
}

$('#marks').addEventListener('click', () => {
  if (!state.file) return;
  renderMarks();
  openSheet(sheetMarks);
});

// Planilha para abrir no Excel ou Google Planilhas. O "\ufeff" no começo faz o Excel ler os acentos.
$('#export-csv').addEventListener('click', () => {
  annotator.finishTrajectory();
  const csv = analysisToCsv(currentAnalysis());
  const name = analysisFileName(state.file.name).replace('.analise.json', '.medicoes.csv');
  downloadFile(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), name);
  showToast(`Salvo em Downloads: ${name}`);
});

// ---------------------------------------------------------------------------
// Área do avaliador (professor), protegida por senha
// ---------------------------------------------------------------------------
// Com a área liberada, a análise ganha a ferramenta "Comentar" e o botão "Dar nota e parecer".
function applyReviewMode() {
  for (const button of document.querySelectorAll('.tool-review')) button.hidden = !state.reviewMode;
  $('#reviewer-name').textContent = state.reviewer;
  if (!state.reviewMode && state.tool === 'comment') selectTool('none');
}

async function askReviewerName() {
  const name = await askValue({ title: 'Qual é o seu nome?', placeholder: 'Ex.: Prof.ª Ana', value: state.reviewer });
  if (!name) return false;
  state.reviewer = name;
  localStorage.setItem('kinovea-reviewer', name);
  applyReviewMode();
  return true;
}

async function enterReviewerArea() {
  if (!state.reviewer && !(await askReviewerName())) return; // sem nome, não entra
  state.startScreen = 'reviewer';
  homeNotice.hidden = true;
  applyReviewMode();
  renderReviewerList();
  showScreen('reviewer');
}

$('#open-reviewer').addEventListener('click', () => {
  if (state.reviewMode) {
    enterReviewerArea();
    return;
  }
  $('#password-input').value = '';
  $('#password-error').hidden = true;
  openSheet(sheetPassword);
  $('#password-input').focus();
});

sheetPassword.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!checkPassword($('#password-input').value, REVIEWER_PASSWORD_HASH)) {
    $('#password-error').hidden = false;
    $('#password-input').select();
    return;
  }
  localStorage.setItem('kinovea-reviewer-unlocked', REVIEWER_PASSWORD_HASH);
  state.reviewMode = true;
  closeSheet();
  enterReviewerArea();
});
$('#password-cancel').addEventListener('click', closeSheet);

$('#reviewer-home').addEventListener('click', () => {
  state.startScreen = 'home';
  renderRecent();
  showScreen('home');
});

$('#reviewer-rename').addEventListener('click', askReviewerName);

$('#reviewer-logout').addEventListener('click', () => {
  localStorage.removeItem('kinovea-reviewer-unlocked');
  state.reviewMode = false;
  state.startScreen = 'home';
  applyReviewMode();
  renderRecent();
  showScreen('home');
  showToast('Você saiu da área do avaliador');
});

$('#reviewer-files').addEventListener('change', async (event) => {
  const files = [...event.target.files];
  event.target.value = '';
  reviewerNotice.hidden = true;
  await openFiles(files);
});

// Trabalhos já abertos neste aparelho, com a nota quando houver.
function renderReviewerList() {
  const items = readRecent(20);
  $('#reviewer-recent').hidden = items.length === 0;
  const list = $('#reviewer-list');
  list.innerHTML = '';
  for (const item of items) {
    const reviewed = hasReviewContent(item.review);
    const hasGrade = reviewed && item.review.grade !== null && item.review.grade !== undefined;
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'list-row';
    button.innerHTML =
      `<span class="row-icon">${icon(reviewed ? 'check' : 'clock')}</span>` +
      '<span class="row-text"><strong></strong><span></span></span><span class="mark-value"></span>';
    button.querySelector('strong').textContent = item.video.name;
    button.querySelector('.row-text span').textContent = reviewed ? 'Avaliado' : 'Sem avaliação';
    button.querySelector('.mark-value').textContent = hasGrade ? formatGrade(item.review.grade) : '';
    button.querySelector('.mark-value').classList.add(isLowGrade(item.review?.grade) ? 'grade-low' : 'grade');
    button.addEventListener('click', () => {
      showHomeNotice(`Escolha o vídeo "${item.video.name}". As marcações e a avaliação voltam sozinhas.`);
      $('#reviewer-files').click();
    });
    li.append(button);
    list.append(li);
  }
}

applyReviewMode();

$('#edit-review').addEventListener('click', () => {
  const review = annotator.serialize().review;
  const gradeInput = $('#review-grade-input');
  const summaryInput = $('#review-summary-input');
  gradeInput.value = review?.grade !== null && review?.grade !== undefined ? formatGrade(review.grade) : '';
  summaryInput.value = review?.summary ?? '';
  openSheet(sheetReview);
  gradeInput.focus();
});

sheetReview.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('#review-grade-input').value.trim().replace(',', '.');
  const grade = text === '' ? null : Number(text);
  if (grade !== null && !(grade >= 0 && grade <= 10)) {
    showToast('A nota vai de 0 a 10.');
    return;
  }
  annotator.updateReview({ grade, summary: $('#review-summary-input').value.trim(), reviewer: state.reviewer });
  renderMarks();
  openSheet(sheetMarks);
  showToast('Avaliação salva. Use "Salvar" para mandar ao aluno.');
});
$('#review-cancel').addEventListener('click', () => {
  renderMarks();
  openSheet(sheetMarks);
});

applyReviewMode();

// ---------------------------------------------------------------------------
// Recentes: análises guardadas neste aparelho
// ---------------------------------------------------------------------------
function readRecent(limit = 5) {
  const items = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key.startsWith('kinovea-analysis:')) continue;
    try {
      items.push(parseAnalysis(localStorage.getItem(key)));
    } catch {
      // ignora registros estragados
    }
  }
  return items.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt))).slice(0, limit);
}

function describeRecent(item) {
  const count = item.annotations.length + (item.calibration ? 1 : 0);
  const when = new Date(item.savedAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
  const reviewed = hasReviewContent(item.review) ? ', avaliada' : '';
  return `${count} ${count === 1 ? 'marcação' : 'marcações'}${reviewed}, ${when}`;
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
  await openFiles([...event.dataTransfer.files]);
});

// Abre um vídeo e/ou uma análise juntos (arrastando no PC ou escolhendo vários na área do avaliador).
async function openFiles(files) {
  const videoFile = files.find(isVideoFile);
  const analysisFile = files.find(isAnalysisFile);
  if (analysisFile && videoFile) state.file = null; // a análise espera o vídeo novo
  if (analysisFile) await openAnalysisFile(analysisFile);
  if (videoFile) await openVideoFile(videoFile);
  if (!videoFile && !analysisFile) showHomeNotice('Escolha um vídeo e/ou um arquivo .analise.json.');
}

// ---------------------------------------------------------------------------
// Teclado (PC)
// ---------------------------------------------------------------------------
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (openSheetElement) closeSheet();
    else annotator.cancelDraft();
    return;
  }
  if (event.key === 'Enter' && state.tool === 'trajectory' && !openSheetElement && event.target.tagName !== 'INPUT') {
    annotator.finishTrajectory();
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
