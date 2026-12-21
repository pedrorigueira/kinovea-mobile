// Monta a lista de marcações de uma análise, em texto pronto para a tela "Marcações".
// Não mexe na tela, por isso é fácil de testar.
import { angleAt, distance, formatDegrees, formatLength, inclination } from './geometry.js';
import { formatSpeed, jumpHeightCm, secondsBetween, trajectorySummary } from './kinematics.js';
import { formatSeconds } from './frames.js';

// Quadros e tempo na tela começam em 1, como no contador do player.
function framesText(start, end) {
  return start === end ? `Quadro ${start + 1}` : `Quadros ${start + 1} a ${end + 1}`;
}

// Primeiro e último quadro em que uma marcação aparece.
export function frameRange(item) {
  if (item.type === 'trajectory') {
    const frames = item.points.map((p) => p.frame);
    return [Math.min(...frames), Math.max(...frames)];
  }
  if (item.type === 'timer') return [Math.min(item.frame, item.endFrame), Math.max(item.frame, item.endFrame)];
  return [item.frame, item.frame];
}

// Devolve [{ id, type, title, value, detail, frame }], na ordem dos quadros.
// id 'calibration' é a calibração; os comentários do avaliador vêm com type 'comment'.
export function describeMarks(analysis) {
  const fps = analysis.captureFps;
  const calibration = analysis.calibration;
  const marks = [];

  if (calibration) {
    marks.push({
      id: 'calibration',
      type: 'calibration',
      title: 'Calibração',
      value: `${calibration.cm.toLocaleString('pt-BR')} cm`,
      detail: framesText(calibration.frame, calibration.frame),
      frame: calibration.frame,
    });
  }

  for (const a of analysis.annotations) {
    const [start, end] = frameRange(a);
    const mark = { id: a.id, type: a.type, frame: start, detail: framesText(start, end) };

    if (a.type === 'angle') Object.assign(mark, { title: 'Ângulo', value: formatDegrees(angleAt(...a.points)) });
    else if (a.type === 'line') Object.assign(mark, { title: 'Linha', value: `${formatDegrees(inclination(...a.points))} da horizontal` });
    else if (a.type === 'distance') Object.assign(mark, { title: 'Distância', value: formatLength(distance(...a.points), calibration) });
    else if (a.type === 'text') Object.assign(mark, { title: 'Texto', value: a.text });
    else if (a.type === 'timer') {
      const seconds = secondsBetween(a.frame, a.endFrame, fps);
      const jump = jumpHeightCm(seconds).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
      Object.assign(mark, {
        title: 'Cronômetro',
        value: formatSeconds(seconds),
        detail: `${mark.detail}. Se for voo de salto: ${jump} cm`,
      });
    } else if (a.type === 'trajectory') {
      const summary = trajectorySummary(a.points, calibration, fps);
      Object.assign(mark, {
        title: 'Trajetória',
        value: summary ? formatSpeed(summary.average, summary.unit) : `${a.points.length} pontos`,
        detail: summary
          ? `Velocidade média. ${mark.detail}, máxima ${formatSpeed(summary.max, summary.unit)}`
          : mark.detail,
      });
    } else continue; // tipo desconhecido (de uma versão futura): não mostra

    marks.push(mark);
  }

  for (const c of analysis.review?.comments ?? []) {
    marks.push({ id: c.id, type: 'comment', title: 'Comentário', value: c.text, detail: framesText(c.frame, c.frame), frame: c.frame });
  }

  return marks.sort((m, n) => m.frame - n.frame);
}
