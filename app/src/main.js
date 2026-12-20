// Player da Fase 1: abrir um vídeo, tocar em câmera lenta e avançar quadro a quadro.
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
};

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

  emptyState.hidden = true;
  player.hidden = false;
  fileInfo.textContent = `${file.name} · ${(file.size / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB · medindo quadros...`;

  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve;
    video.onerror = () => reject(new Error('O navegador não conseguiu abrir este vídeo.'));
  });

  state.fileFrameDuration = await measureFrameDuration();
  state.frameCount = totalFrames(video.duration, state.fileFrameDuration);
  seek.max = String(state.frameCount - 1);

  const fileFps = 1 / state.fileFrameDuration;
  fileInfo.textContent =
    `${file.name} · ${video.videoWidth}x${video.videoHeight} · ` +
    `${fileFps.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} fps no arquivo · ` +
    `${state.frameCount} quadros`;

  video.playbackRate = Number(speed.value);
  if (hasFrameCallback && !state.listeningFrames) {
    state.listeningFrames = true;
    video.requestVideoFrameCallback(onVideoFrame);
  }
  goToFrame(0);
}

// --- Eventos ---
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;
  openFile(file).catch((error) => {
    fileInfo.textContent = `${error.message} Se o vídeo for HEVC (.mov ou .mp4 do iPhone/Samsung), tente no Chrome do celular.`;
  });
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

captureFpsSelect.addEventListener('change', () => showFrameAt(seekTimeForFrame(state.currentFrame, state.fileFrameDuration)));

// Atalhos de teclado para quando o app estiver aberto no PC.
document.addEventListener('keydown', (event) => {
  if (player.hidden || event.target.tagName === 'SELECT') return;
  if (event.key === 'ArrowRight') goToFrame(state.currentFrame + 1);
  else if (event.key === 'ArrowLeft') goToFrame(state.currentFrame - 1);
  else if (event.key === ' ') {
    event.preventDefault();
    playPause.click();
  }
});

// --- PWA: guarda o app no aparelho para abrir sem internet ---
// Só funciona em localhost ou HTTPS. Pela rede Wi-Fi (http://192.168...) é ignorado.
if ('serviceWorker' in navigator && window.isSecureContext && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
}
