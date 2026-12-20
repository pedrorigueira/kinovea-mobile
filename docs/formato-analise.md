# Formato do arquivo de análise (`.analise.json`)

O app salva cada análise num arquivo JSON. O mesmo arquivo será lido pelo site do PC (Fase 3), então mudanças neste formato precisam aumentar o campo `version`.

```json
{
  "format": "kinovea-mobile-analysis",
  "version": 1,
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
    { "id": "lx2k9b7c2d", "type": "text", "frame": 412, "points": [{ "x": 300, "y": 40 }], "text": "joelho" }
  ]
}
```

## Campos
| Campo | Significado |
| --- | --- |
| `video.name` e `video.size` | Identificam o vídeo. O vídeo em si **não** vai no arquivo. |
| `video.fileFrameDuration` | Duração de um quadro no arquivo, em segundos, medida pelo app (cerca de 1/30 em câmera lenta). |
| `captureFps` | fps de gravação confirmado pelo usuário. O tempo real de um quadro é `frame / captureFps`. |
| `calibration` | Linha sobre algo de tamanho conhecido: `cm` centímetros valem a distância entre os dois pontos. `null` se não houver. |
| `annotations[].type` | `line` (2 pontos), `distance` (2), `angle` (3, vértice no meio), `text` (1, com `text`). |
| `annotations[].frame` | Quadro em que o desenho foi feito, começando em 0. |
| `points` | Coordenadas em **pixels do vídeo** (0 a `width`, 0 a `height`), com origem no canto superior esquerdo. Não dependem do tamanho da tela. |

As medidas (graus, cm) não são salvas: são recalculadas a partir dos pontos, com as funções de `app/src/geometry.js`.
