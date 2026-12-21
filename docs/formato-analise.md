# Formato do arquivo de análise (`.analise.json`)

O app salva cada análise num arquivo JSON. O mesmo arquivo será lido pelo site do PC (Fase 3), então mudanças neste formato precisam aumentar o campo `version`.

```json
{
  "format": "kinovea-mobile-analysis",
  "version": 2,
  "savedAt": "2026-12-20T23:59:00.000Z",
  "video": {
    "name": "salto.mp4",
    "size": 12345678,
    "width": 1920,
    "height": 1080,
    "frameCount": 1724,
    "fileFrameDuration": 0.0333
  },
  "captureFps": 240,
  "calibration": {
    "frame": 0,
    "points": [{ "x": 100, "y": 900 }, { "x": 600, "y": 900 }],
    "cm": 100
  },
  "annotations": [
    { "id": "lx2k9a3f1b", "type": "angle", "frame": 412, "points": [{ "x": 1, "y": 2 }, { "x": 3, "y": 4 }, { "x": 5, "y": 6 }] },
    { "id": "lx2k9b7c2d", "type": "text", "frame": 412, "points": [{ "x": 300, "y": 40 }], "text": "joelho" },
    { "id": "lx2k9c1e3f", "type": "trajectory", "frame": 400, "points": [{ "x": 500, "y": 600, "frame": 400 }, { "x": 540, "y": 590, "frame": 404 }] },
    { "id": "lx2k9d4a5b", "type": "timer", "frame": 380, "endFrame": 512, "points": [] }
  ],
  "review": {
    "reviewer": "Prof.ª Ana",
    "grade": 8.5,
    "summary": "Boa amplitude. Cuidado com o tronco.",
    "comments": [{ "id": "lx2k9e6c7d", "frame": 412, "points": [{ "x": 700, "y": 300 }], "text": "tronco inclinou cedo" }]
  }
}
```

## Campos
| Campo | Significado |
| --- | --- |
| `video.name` e `video.size` | Identificam o vídeo. O vídeo em si **não** vai no arquivo. |
| `video.fileFrameDuration` | Duração de um quadro no arquivo, em segundos, medida pelo app (cerca de 1/30 em câmera lenta). |
| `captureFps` | fps de gravação confirmado pelo usuário. O tempo real de um quadro é `frame / captureFps`. |
| `calibration` | Linha sobre algo de tamanho conhecido: `cm` centímetros valem a distância entre os dois pontos. `null` se não houver. |
| `annotations[].type` | `line` (2 pontos), `distance` (2), `angle` (3, vértice no meio), `text` (1, com `text`), `trajectory` (2 ou mais, cada ponto com seu `frame`), `timer` (sem pontos, do `frame` ao `endFrame`). |
| `annotations[].frame` | Quadro em que o desenho foi feito, começando em 0. |
| `review` | Avaliação do professor (modo avaliador): nome, nota de 0 a 10 (ou `null`), parecer e comentários presos a um quadro. `null` se não houver. |
| `points` | Coordenadas em **pixels do vídeo** (0 a `width`, 0 a `height`), com origem no canto superior esquerdo. Não dependem do tamanho da tela. |

## Versões
- **1:** linhas, distâncias, ângulos, textos e calibração.
- **2:** acrescenta `trajectory`, `timer` e `review`. O app abre arquivos da versão 1 normalmente.

As medidas (graus, cm, m/s, segundos) não são salvas: são recalculadas a partir dos pontos, com as funções de `app/src/geometry.js` e `app/src/kinematics.js`.
