// Camada de desenho sobre o vídeo: linhas, distâncias, ângulos, textos e a calibração.
//
// Como funciona:
// - Um <canvas> transparente fica exatamente em cima do <video>.
// - Cada desenho guarda o número do quadro em que foi feito e aparece só nesse quadro
//   (ou em todos, se "Mostrar em todos os quadros" estiver marcado).
// - Os pontos ficam em pixels do vídeo (ver geometry.js), e são convertidos para a tela só na hora de desenhar.
import { angleAt, contentRect, distance, formatDegrees, formatLength, inclination } from './geometry.js';

const COLORS = {
  line: '#facc15', // amarelo
  distance: '#38bdf8', // azul
  angle: '#f472b6', // rosa
  text: '#ffffff',
  calibration: '#22c55e', // verde
};

// Quantos pontos cada ferramenta precisa para ficar pronta.
const POINTS_NEEDED = { line: 2, distance: 2, calibration: 2, angle: 3, text: 1 };

// Arrastar mais que isso (em pixels da tela) conta como "arrastar", e não como "tocar".
const DRAG_THRESHOLD = 10;

export function createAnnotator({ canvas, video, getFrame, askValue, onChange }) {
  const ctx = canvas.getContext('2d');

  // Tudo o que é salvo na análise.
  const data = { annotations: [], calibration: null };

  let tool = 'none'; // ferramenta escolhida
  let showAll = false; // mostrar desenhos de todos os quadros?
  let draft = null; // desenho em andamento: { type, points, hover }
  let pointerStart = null; // onde o dedo encostou, para saber se foi toque ou arraste

  // --- Conversão entre tela e vídeo ---
  function rect() {
    return contentRect(canvas.clientWidth, canvas.clientHeight, video.videoWidth, video.videoHeight);
  }

  function toVideoPoint(event) {
    const box = canvas.getBoundingClientRect();
    const r = rect();
    return {
      x: (event.clientX - box.left - r.x) / r.scale,
      y: (event.clientY - box.top - r.y) / r.scale,
    };
  }

  function toScreen(point, r) {
    return { x: r.x + point.x * r.scale, y: r.y + point.y * r.scale };
  }

  // --- Desenho ---
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    redraw();
  }

  function redraw() {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // desenhamos em pixels de CSS; o dpr deixa nítido
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    if (!video.videoWidth) return;

    const r = rect();
    const frame = getFrame();

    if (data.calibration && (showAll || data.calibration.frame === frame)) {
      drawShape({ type: 'calibration', points: data.calibration.points, cm: data.calibration.cm }, r);
    }
    for (const annotation of data.annotations) {
      if (showAll || annotation.frame === frame) drawShape(annotation, r);
    }
    if (draft) {
      const points = draft.hover ? [...draft.points, draft.hover] : draft.points;
      drawShape({ ...draft, points }, r);
    }
  }

  function drawShape(shape, r) {
    const color = COLORS[shape.type];
    const pts = shape.points.map((p) => toScreen(p, r));

    if (shape.type === 'text') {
      drawLabel(shape.text, pts[0], color);
      return;
    }

    // Segmentos ligando os pontos em ordem
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Bolinhas nos pontos
    ctx.fillStyle = color;
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    const [a, b, c] = shape.points;
    if (shape.type === 'line' && b) {
      drawLabel(`${formatDegrees(inclination(a, b))} da horizontal`, midpoint(pts[0], pts[1]), color);
    } else if (shape.type === 'distance' && b) {
      drawLabel(formatLength(distance(a, b), data.calibration), midpoint(pts[0], pts[1]), color);
    } else if (shape.type === 'calibration' && b) {
      const text = shape.cm ? `${shape.cm.toLocaleString('pt-BR')} cm (referência)` : 'referência';
      drawLabel(text, midpoint(pts[0], pts[1]), color);
    } else if (shape.type === 'angle' && c) {
      drawAngleArc(pts[0], pts[1], pts[2], color);
      drawLabel(formatDegrees(angleAt(a, b, c)), { x: pts[1].x + 12, y: pts[1].y - 12 }, color);
    }
  }

  // Arco pequeno no vértice, para mostrar qual ângulo está sendo medido.
  function drawAngleArc(a, vertex, c, color) {
    const start = Math.atan2(a.y - vertex.y, a.x - vertex.x);
    const end = Math.atan2(c.y - vertex.y, c.x - vertex.x);
    let sweep = end - start;
    // Desenha sempre pelo lado menor (o ângulo de 0 a 180°)
    if (sweep > Math.PI) sweep -= Math.PI * 2;
    if (sweep < -Math.PI) sweep += Math.PI * 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(vertex.x, vertex.y, 24, start, start + sweep, sweep < 0);
    ctx.stroke();
  }

  // Texto com fundo escuro, para ler em cima de qualquer imagem.
  function drawLabel(text, at, color) {
    ctx.font = "650 14px 'Figtree Variable', system-ui, sans-serif";
    const width = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(at.x - 4, at.y - 16, width + 8, 22);
    ctx.fillStyle = color;
    ctx.fillText(text, at.x, at.y);
  }

  function midpoint(p, q) {
    return { x: (p.x + q.x) / 2 + 8, y: (p.y + q.y) / 2 - 8 };
  }

  // --- Toques e cliques ---
  function screenDistance(e1, e2) {
    return Math.hypot(e1.clientX - e2.clientX, e1.clientY - e2.clientY);
  }

  canvas.addEventListener('pointerdown', async (event) => {
    if (tool === 'none' || !video.videoWidth) return;
    event.preventDefault();
    video.pause(); // desenhar com o vídeo andando não faz sentido
    const point = toVideoPoint(event);

    if (tool === 'text') {
      const text = await askValue('Texto da anotação', 'text');
      if (text) addAnnotation({ type: 'text', points: [point], text });
      return;
    }

    if (!draft) draft = { type: tool, points: [] };
    draft.points.push(point);
    draft.hover = point;
    pointerStart = { clientX: event.clientX, clientY: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    await finishIfReady();
    redraw();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!draft) return;
    draft.hover = toVideoPoint(event);
    redraw();
  });

  canvas.addEventListener('pointerup', async (event) => {
    if (!draft || !pointerStart) return;
    // Se o dedo arrastou, o ponto onde ele soltou também conta.
    // Assim dá para fazer uma linha com um arraste OU com dois toques.
    if (screenDistance(pointerStart, event) > DRAG_THRESHOLD) {
      draft.points.push(toVideoPoint(event));
    }
    pointerStart = null;
    await finishIfReady();
    redraw();
  });

  async function finishIfReady() {
    if (!draft || draft.points.length < POINTS_NEEDED[draft.type]) return;
    const done = { type: draft.type, points: draft.points.slice(0, POINTS_NEEDED[draft.type]) };
    draft = null;

    if (done.type === 'calibration') {
      const answer = await askValue('Comprimento real da referência, em cm', 'number');
      const cm = Number(String(answer).replace(',', '.'));
      if (cm > 0) {
        data.calibration = { frame: getFrame(), points: done.points, cm };
        changed();
      }
      redraw();
      return;
    }
    addAnnotation(done);
  }

  function addAnnotation(annotation) {
    data.annotations.push({ id: newId(), frame: getFrame(), ...annotation });
    changed();
  }

  // Identificador único de cada desenho. (crypto.randomUUID só existe em HTTPS/localhost,
  // e pelo Wi-Fi o app roda em http, então usamos uma alternativa simples.)
  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function changed() {
    redraw();
    onChange(serialize());
  }

  // --- O que o resto do app pode chamar ---
  function setTool(newTool) {
    tool = newTool;
    draft = null;
    // Com uma ferramenta ativa, o toque desenha em vez de rolar a página.
    canvas.style.touchAction = tool === 'none' ? 'auto' : 'none';
    canvas.style.cursor = tool === 'none' ? 'default' : 'crosshair';
    redraw();
  }

  function cancelDraft() {
    draft = null;
    redraw();
  }

  function undo() {
    if (draft) return cancelDraft();
    data.annotations.pop();
    changed();
  }

  function clearFrame() {
    const frame = getFrame();
    data.annotations = data.annotations.filter((a) => a.frame !== frame);
    if (data.calibration && data.calibration.frame === frame) data.calibration = null;
    changed();
  }

  function setShowAll(value) {
    showAll = value;
    redraw();
  }

  function load(saved) {
    data.annotations = Array.isArray(saved?.annotations) ? saved.annotations : [];
    data.calibration = saved?.calibration ?? null;
    draft = null;
    redraw();
  }

  function serialize() {
    return { annotations: data.annotations, calibration: data.calibration };
  }

  return { resize, redraw, setTool, cancelDraft, undo, clearFrame, setShowAll, load, serialize };
}
