// Exporta as medições como planilha CSV, no padrão brasileiro (";" entre colunas e vírgula decimal),
// para abrir direto no Excel ou no Google Planilhas.
import { angleAt, distance, inclination, pixelsToCm } from './geometry.js';
import { jumpHeightCm, secondsBetween, segmentSpeeds } from './kinematics.js';

const HEADER = ['tipo', 'quadro', 'tempo_real_s', 'valor', 'unidade', 'detalhe'];

function number(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  return value.toFixed(digits).replace('.', ',');
}

// Coloca aspas quando o texto tem ; ou aspas ou quebra de linha.
// Segurança: um texto que começa com = + - @ viraria fórmula no Excel (e uma fórmula pode
// rodar comandos). Por isso ele ganha um apóstrofo na frente, e o Excel mostra como texto.
function cell(value) {
  let text = String(value ?? '');
  if (/^[=+@\t\r]/.test(text) || /^-(?![\d,])/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// analysis: o objeto salvo (ver analysis.js). Devolve o texto do CSV.
export function analysisToCsv(analysis) {
  const fps = analysis.captureFps;
  const calibration = analysis.calibration;
  const rows = [];
  const time = (frame) => number(frame / fps);
  const length = (px) => {
    const cm = pixelsToCm(px, calibration);
    return cm === null ? [number(px, 1), 'px'] : [number(cm, 1), 'cm'];
  };

  if (calibration) {
    rows.push(['calibracao', calibration.frame + 1, time(calibration.frame), number(calibration.cm, 1), 'cm', 'medida de referência']);
  }

  for (const a of analysis.annotations) {
    const frame = a.frame + 1; // na planilha, o primeiro quadro é 1, como na tela
    if (a.type === 'angle') rows.push(['angulo', frame, time(a.frame), number(angleAt(...a.points), 1), 'graus', '']);
    else if (a.type === 'line') rows.push(['linha', frame, time(a.frame), number(inclination(...a.points), 1), 'graus', 'inclinação em relação à horizontal']);
    else if (a.type === 'distance') rows.push(['distancia', frame, time(a.frame), ...length(distance(...a.points)), '']);
    else if (a.type === 'text') rows.push(['texto', frame, time(a.frame), '', '', a.text]);
    else if (a.type === 'timer') {
      const seconds = secondsBetween(a.frame, a.endFrame, fps);
      rows.push(['cronometro', frame, time(a.frame), number(seconds), 's', `até o quadro ${a.endFrame + 1}; se for tempo de voo, salto de ${number(jumpHeightCm(seconds), 1)} cm`]);
    } else if (a.type === 'trajectory') {
      const speeds = new Map(segmentSpeeds(a.points, calibration, fps).map((s) => [s.frame, s]));
      for (const p of [...a.points].sort((m, n) => m.frame - n.frame)) {
        const s = speeds.get(p.frame);
        rows.push(['trajetoria', p.frame + 1, time(p.frame), s ? number(s.speed, 3) : '', s ? s.unit : '', `x=${number(p.x, 1)} px; y=${number(p.y, 1)} px`]);
      }
    }
  }

  for (const c of analysis.review?.comments ?? []) {
    rows.push(['comentario_avaliador', c.frame + 1, time(c.frame), '', '', c.text]);
  }
  if (analysis.review?.grade !== undefined && analysis.review?.grade !== null) {
    rows.push(['nota_avaliador', '', '', number(analysis.review.grade, 1), '', analysis.review.summary ?? '']);
  }

  return [HEADER, ...rows].map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n';
}
