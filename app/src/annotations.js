// Camada de desenho sobre o vídeo: linhas, distâncias, ângulos, textos, calibração,
// trajetórias, cronômetros e os comentários do avaliador.
//
// Como funciona:
// - Um <canvas> transparente fica exatamente em cima do <video>.
// - Cada desenho guarda o número do quadro em que foi feito e aparece só nesse quadro
//   (ou em todos, se "Mostrar em todos os quadros" estiver ligado).
//   Trajetórias e cronômetros aparecem do primeiro ao último quadro deles.
// - Os pontos ficam em pixels do vídeo (ver geometry.js), e são convertidos para a tela só na hora de desenhar.
// - Na ferramenta "Navegar", dá para arrastar qualquer ponto para corrigir um desenho.
import { angleAt, contentRect, distance, formatDegrees, formatLength, inclination } from './geometry.js';
import { formatSpeed, secondsBetween, segmentSpeeds } from './kinematics.js';
import { formatSeconds } from './frames.js';
import { frameRange } from './summary.js';

const COLORS = {
  line: '#facc15', // amarelo
  distance: '#38bdf8', // azul
  angle: '#f472b6', // rosa
  text: '#ffffff',
  calibration: '#22c55e', // verde
  trajectory: '#fb923c', // laranja
  timer: '#ffffff',
  comment: '#c4b5fd', // lilás, a cor do avaliador
};

// Quantos pontos cada ferramenta precisa para ficar pronta.
const POINTS_NEEDED = { line: 2, distance: 2, calibration: 2, angle: 3 };

// Arrastar mais que isso (em pixels da tela) conta como "arrastar", e não como "tocar".
const DRAG_THRESHOLD = 10;
// Distância máxima (em pixels da tela) para "pegar" um ponto com o dedo.
const GRAB_RADIUS = 24;

export function createAnnotator({
  canvas,
  video,
  getFrame,
  getFps,
  getReviewer,
  askValue,
  onChange,
  onDraft,
  onTrajectoryPoint,
  onTimer,
  notify, // mostra um aviso curto para a pessoa (toast)
}) {
  const ctx = canvas.getContext('2d');

  // Tudo o que é salvo na análise.
  const data = { annotations: [], calibration: null, review: null };

  let tool = 'none'; // ferramenta escolhida
  let showAll = false; // mostrar desenhos de todos os quadros?
  let draft = null; // desenho em andamento: { type, points, hover } ou { type: 'timer', start }
  let pointerStart = null; // onde o dedo encostou, para saber se foi toque ou arraste
  let grabbed = null; // ponto sendo arrastado na ferramenta "Navegar"
  let grabbedFrom = null; // onde o ponto estava antes de arrastar
  // Tudo o que foi feito nesta sessão, para o "desfazer". Cada item diz como voltar atrás:
  //   { kind: 'add', id }                       criou uma marcação
  //   { kind: 'calibration', previous }         calibrou (previous = calibração anterior ou null)
  //   { kind: 'remove', items: [...] }          apagou uma ou mais marcações
  //   { kind: 'move', point, x, y }             arrastou um ponto (x, y = onde ele estava)
  let history = [];

  // --- Conversão entre tela e vídeo ---
  function rect() {
    return contentRect(canvas.clientWidth, canvas.clientHeight, video.videoWidth, video.videoHeight);
  }

  // Ponto do dedo em pixels do vídeo. Um toque na faixa preta vai para a borda da imagem,
  // para nenhum ponto ficar fora do vídeo.
  function toVideoPoint(event) {
    const box = canvas.getBoundingClientRect();
    const r = rect();
    const x = (event.clientX - box.left - r.x) / r.scale;
    const y = (event.clientY - box.top - r.y) / r.scale;
    return {
      x: Math.min(Math.max(x, 0), video.videoWidth),
      y: Math.min(Math.max(y, 0), video.videoHeight),
    };
  }

  function toScreen(point, r) {
    return { x: r.x + point.x * r.scale, y: r.y + point.y * r.scale };
  }

  // Uma marcação aparece no quadro atual?
  function isVisible(item, frame) {
    if (showAll) return true;
    const [start, end] = frameRange(item);
    return frame >= start && frame <= end;
  }

  function comments() {
    return data.review?.comments ?? [];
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

    if (data.calibration && isVisible(data.calibration, frame)) {
      drawShape({ type: 'calibration', points: data.calibration.points, cm: data.calibration.cm }, r);
    }
    let timerRow = 0;
    for (const annotation of data.annotations) {
      if (!isVisible(annotation, frame)) continue;
      if (annotation.type === 'timer') drawTimer(annotation.frame, annotation.endFrame, timerRow++);
      else drawShape(annotation, r);
    }
    for (const comment of comments()) {
      if (isVisible({ type: 'comment', frame: comment.frame }, frame)) drawShape({ ...comment, type: 'comment' }, r);
    }
    if (draft?.type === 'timer') drawTimer(draft.start, frame, timerRow, true);
    else if (draft?.type === 'trajectory') drawShape(draft, r);
    else if (draft) {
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
    if (shape.type === 'comment') {
      drawDot(pts[0], color, 6);
      drawLabel(shape.text, { x: pts[0].x + 12, y: pts[0].y + 5 }, color);
      return;
    }
    if (shape.type === 'trajectory') {
      drawTrajectory(shape, pts);
      return;
    }

    // Segmentos ligando os pontos em ordem
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    for (const p of pts) drawDot(p, color, 5);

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

  // Trajetória: o caminho todo, com destaque no ponto do quadro atual e a velocidade dele.
  function drawTrajectory(shape, pts) {
    const color = COLORS.trajectory;
    const order = shape.points.map((p, i) => i).sort((i, j) => shape.points[i].frame - shape.points[j].frame);
    const frame = getFrame();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    order.forEach((i, k) => (k === 0 ? ctx.moveTo(pts[i].x, pts[i].y) : ctx.lineTo(pts[i].x, pts[i].y)));
    ctx.stroke();

    // O ponto "atual" é o último marcado até este quadro.
    let current = order[0];
    for (const i of order) if (shape.points[i].frame <= frame) current = i;
    for (const i of order) drawDot(pts[i], color, i === current ? 7 : 3.5);

    const speeds = segmentSpeeds(shape.points, data.calibration, getFps());
    const speed = speeds.find((s) => s.frame === shape.points[current].frame);
    if (speed) drawLabel(formatSpeed(speed.speed, speed.unit), { x: pts[current].x + 12, y: pts[current].y - 12 }, color);
  }

  // Cronômetro: um selo no alto do vídeo (abaixo da dica), com o tempo real decorrido.
  function drawTimer(start, end, row, running = false) {
    const seconds = secondsBetween(start, Math.max(start, Math.min(end, getFrame())), getFps());
    const total = running ? '' : ` de ${formatSeconds(secondsBetween(start, end, getFps()))}`;
    const r = rect();
    drawLabel(`Cronômetro ${formatSeconds(seconds)}${total}`, { x: r.x + 12, y: Math.max(r.y + 28, 88) + row * 28 }, COLORS.timer);
  }

  function drawDot(p, color, radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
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

  // --- Pegar um ponto para arrastar ---
  // Procura, entre os desenhos visíveis, o ponto mais perto do dedo.
  function findPoint(event) {
    const box = canvas.getBoundingClientRect();
    const r = rect();
    const frame = getFrame();
    const finger = { x: event.clientX - box.left, y: event.clientY - box.top };
    const candidates = [];
    if (data.calibration && isVisible(data.calibration, frame)) candidates.push(data.calibration.points);
    for (const a of data.annotations) if (a.points?.length && isVisible(a, frame)) candidates.push(a.points);
    for (const c of comments()) if (isVisible({ type: 'comment', frame: c.frame }, frame)) candidates.push(c.points);

    let best = null;
    let bestDistance = GRAB_RADIUS;
    for (const points of candidates) {
      for (const point of points) {
        const d = distance(toScreen(point, r), finger);
        if (d < bestDistance) {
          best = point;
          bestDistance = d;
        }
      }
    }
    return best;
  }

  // --- Toques e cliques ---
  function screenDistance(e1, e2) {
    return Math.hypot(e1.clientX - e2.clientX, e1.clientY - e2.clientY);
  }

  canvas.addEventListener('pointerdown', async (event) => {
    if (!video.videoWidth) return;
    event.preventDefault();

    if (tool === 'none') {
      grabbed = findPoint(event);
      if (grabbed) {
        grabbedFrom = { x: grabbed.x, y: grabbed.y };
        video.pause();
        canvas.setPointerCapture(event.pointerId);
      }
      return;
    }

    video.pause(); // desenhar com o vídeo andando não faz sentido
    const point = toVideoPoint(event);

    if (tool === 'text' || tool === 'comment') {
      const text = await askValue(
        tool === 'text'
          ? { title: 'Texto da anotação', placeholder: 'Ex.: joelho direito' }
          : { title: 'Comentário do avaliador', placeholder: 'Ex.: o tronco inclinou cedo demais' },
      );
      if (!text) return;
      if (tool === 'text') addAnnotation({ type: 'text', points: [point], text });
      else addComment(point, text);
      return;
    }

    if (tool === 'timer') {
      markTimer();
      return;
    }

    if (tool === 'trajectory') {
      addTrajectoryPoint(point);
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
    if (grabbed) {
      Object.assign(grabbed, toVideoPoint(event)); // muda x e y, e mantém o quadro (trajetória)
      redraw();
      return;
    }
    if (!draft?.points || draft.type === 'trajectory') return;
    draft.hover = toVideoPoint(event);
    redraw();
  });

  canvas.addEventListener('pointerup', async (event) => {
    if (grabbed) {
      // Só conta como mudança se o ponto saiu do lugar (um toque simples não entra no "desfazer").
      if (grabbed.x !== grabbedFrom.x || grabbed.y !== grabbedFrom.y) {
        history.push({ kind: 'move', point: grabbed, ...grabbedFrom });
        changed();
      }
      grabbed = null;
      return;
    }
    const start = pointerStart;
    pointerStart = null;
    if (!start || !POINTS_NEEDED[draft?.type]) return; // trajetória e cronômetro não usam arraste
    // Se o dedo arrastou, o ponto onde ele soltou também conta.
    // Assim dá para fazer uma linha com um arraste OU com dois toques.
    if (screenDistance(start, event) > DRAG_THRESHOLD) {
      draft.points.push(toVideoPoint(event));
    }
    await finishIfReady();
    redraw();
  });

  // Mostra a mãozinha quando o mouse passa sobre um ponto que dá para arrastar (PC).
  canvas.addEventListener('pointermove', (event) => {
    if (tool !== 'none' || grabbed || event.pointerType !== 'mouse') return;
    canvas.style.cursor = findPoint(event) ? 'grab' : 'default';
  });

  async function finishIfReady() {
    const needed = POINTS_NEEDED[draft?.type];
    if (!needed || draft.points.length < needed) return;
    const done = { type: draft.type, points: draft.points.slice(0, needed) };
    draft = null;

    if (done.type === 'calibration') {
      const answer = await askValue({ title: 'Quanto mede a referência?', type: 'number', placeholder: 'Ex.: 100', suffix: 'cm' });
      if (answer === null) return redraw(); // cancelou
      const cm = Number(String(answer).replace(',', '.'));
      if (Number.isFinite(cm) && cm > 0) {
        history.push({ kind: 'calibration', previous: data.calibration });
        data.calibration = { frame: getFrame(), points: done.points, cm };
        changed();
      } else {
        notify?.('Digite só o número em centímetros, como 100. Marque a referência de novo.');
      }
      redraw();
      return;
    }
    addAnnotation(done);
  }

  function addAnnotation(annotation) {
    const id = newId();
    data.annotations.push({ id, frame: getFrame(), ...annotation });
    history.push({ kind: 'add', id });
    changed();
  }

  // --- Trajetória: um ponto por quadro ---
  // Cada toque marca onde a parte do corpo está neste quadro, e o app avança alguns quadros.
  function addTrajectoryPoint(point) {
    if (draft?.type !== 'trajectory') draft = { type: 'trajectory', points: [] };
    const frame = getFrame();
    // Tocar de novo no mesmo quadro corrige o ponto, em vez de criar outro.
    draft.points = draft.points.filter((p) => p.frame !== frame);
    draft.points.push({ ...point, frame });
    draftChanged();
    redraw();
    onTrajectoryPoint?.();
  }

  // Guarda a trajetória em andamento (precisa de pelo menos 2 pontos).
  function finishTrajectory() {
    if (draft?.type !== 'trajectory') return;
    const points = [...draft.points].sort((a, b) => a.frame - b.frame);
    draft = null;
    draftChanged();
    if (points.length >= 2) {
      const id = newId();
      data.annotations.push({ id, type: 'trajectory', frame: points[0].frame, points });
      history.push({ kind: 'add', id });
      changed();
    } else {
      redraw();
    }
  }

  // --- Cronômetro: marca o início e depois o fim ---
  function markTimer() {
    const frame = getFrame();
    if (draft?.type !== 'timer') {
      draft = { type: 'timer', start: frame };
      draftChanged();
      redraw();
      return;
    }
    const start = Math.min(draft.start, frame);
    const end = Math.max(draft.start, frame);
    draft = null;
    draftChanged();
    const timer = { id: newId(), type: 'timer', frame: start, endFrame: end, points: [] };
    data.annotations.push(timer);
    history.push({ kind: 'add', id: timer.id });
    changed();
    onTimer?.(timer);
  }

  // --- Avaliação (modo avaliador) ---
  function ensureReview() {
    if (!data.review) data.review = { reviewer: '', grade: null, summary: '', comments: [] };
    if (!Array.isArray(data.review.comments)) data.review.comments = [];
    if (!data.review.reviewer) data.review.reviewer = getReviewer?.() ?? '';
    return data.review;
  }

  function addComment(point, text) {
    const id = newId();
    ensureReview().comments.push({ id, frame: getFrame(), points: [point], text });
    history.push({ kind: 'add', id });
    changed();
  }

  // Muda nome do avaliador, nota ou parecer.
  function updateReview(fields) {
    Object.assign(ensureReview(), fields);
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

  // Avisa a tela sobre o desenho em andamento (para mostrar "Concluir" ou "Marcar fim").
  function draftChanged() {
    if (draft?.type === 'trajectory') onDraft?.({ type: 'trajectory', count: draft.points.length });
    else if (draft?.type === 'timer') onDraft?.({ type: 'timer', start: draft.start });
    else onDraft?.(null);
  }

  // --- O que o resto do app pode chamar ---
  function setTool(newTool) {
    if (draft?.type === 'trajectory') finishTrajectory(); // trocar de ferramenta guarda a trajetória
    tool = newTool;
    draft = null;
    draftChanged();
    // A tela de análise não rola, então o toque no vídeo é sempre do app (desenhar ou arrastar).
    canvas.style.touchAction = 'none';
    canvas.style.cursor = tool === 'none' ? 'default' : 'crosshair';
    redraw();
  }

  function cancelDraft() {
    draft = null;
    draftChanged();
    redraw();
  }

  // Tira marcações e devolve o que saiu, com a posição, para o "desfazer" poder pôr de volta.
  function takeOut(shouldRemove) {
    const items = [];
    if (data.calibration && shouldRemove({ ...data.calibration, id: 'calibration', type: 'calibration' })) {
      items.push({ list: 'calibration', item: data.calibration });
      data.calibration = null;
    }
    data.annotations = data.annotations.filter((a, index) => {
      if (!shouldRemove(a)) return true;
      items.push({ list: 'annotations', item: a, index });
      return false;
    });
    if (data.review) {
      data.review.comments = comments().filter((c, index) => {
        if (!shouldRemove({ ...c, type: 'comment' })) return true;
        items.push({ list: 'comments', item: c, index });
        return false;
      });
    }
    return items;
  }

  function putBack(items) {
    for (const { list, item, index } of [...items].reverse()) {
      if (list === 'calibration') data.calibration = item;
      else if (list === 'annotations') data.annotations.splice(Math.min(index, data.annotations.length), 0, item);
      else ensureReview().comments.splice(Math.min(index, comments().length), 0, item);
    }
  }

  // Apaga uma marcação pelo id ('calibration' apaga a calibração). Dá para desfazer.
  function remove(id) {
    const items = takeOut((item) => item.id === id);
    if (items.length) history.push({ kind: 'remove', items });
    changed();
  }

  function canUndo() {
    return Boolean(draft) || history.length > 0;
  }

  // Desfaz: primeiro o desenho em andamento (ou o último ponto da trajetória), depois a última ação.
  function undo() {
    if (draft?.type === 'trajectory' && draft.points.length > 1) {
      draft.points.pop();
      draftChanged();
      return redraw();
    }
    if (draft) return cancelDraft();
    const last = history.pop();
    if (!last) return;
    if (last.kind === 'add') takeOut((item) => item.id === last.id);
    else if (last.kind === 'calibration') data.calibration = last.previous;
    else if (last.kind === 'remove') putBack(last.items);
    else if (last.kind === 'move') Object.assign(last.point, { x: last.x, y: last.y });
    changed();
  }

  // Apaga o que aparece neste quadro (trajetórias e cronômetros que passam por ele também). Dá para desfazer.
  function clearFrame() {
    const frame = getFrame();
    const items = takeOut((item) => {
      const [start, end] = frameRange(item);
      return frame >= start && frame <= end;
    });
    if (items.length) history.push({ kind: 'remove', items });
    changed();
    return items.length;
  }

  function setShowAll(value) {
    showAll = value;
    redraw();
  }

  function load(saved) {
    data.annotations = Array.isArray(saved?.annotations) ? saved.annotations : [];
    data.calibration = saved?.calibration ?? null;
    data.review = saved?.review ?? null;
    draft = null;
    history = [];
    draftChanged();
    redraw();
  }

  function serialize() {
    return { annotations: data.annotations, calibration: data.calibration, review: data.review };
  }

  return {
    resize,
    redraw,
    setTool,
    cancelDraft,
    undo,
    canUndo,
    remove,
    clearFrame,
    setShowAll,
    load,
    serialize,
    finishTrajectory,
    markTimer,
    updateReview,
  };
}
