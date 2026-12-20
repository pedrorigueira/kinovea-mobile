# app

PWA do Kinovea Mobile: abre um vídeo do celular, toca em câmera lenta, avança quadro a quadro, desenha e mede sobre o quadro.

## Rodar no PC e abrir no celular

```powershell
cd app
npm install
npm run dev -- --host
```

- **Pelo cabo USB (recomendado):** no Chrome do PC, abra `chrome://inspect/#devices`, ative o Port forwarding `5173 -> localhost:5173` e abra `http://localhost:5173` no Chrome do celular.
- **Pelo Wi-Fi:** abra no celular o endereço "Network" que o Vite mostra (`http://192.168...:5173`). Funciona, mas sem instalar como PWA.

## Como testar a Fase 1
1. Grave 3 a 5 segundos em câmera lenta (240 fps) de algo com tempo conhecido, como um cronômetro na tela de outro aparelho.
2. Abra o vídeo no app e confirme o "fps de captura" (240).
3. Avance quadro a quadro: cada toque deve mudar a imagem em exatamente um quadro, e o "Tempo real" deve bater com o cronômetro filmado.

## Como testar a Fase 2
1. Filme algo com uma medida conhecida no mesmo plano do movimento (uma trena no chão, um cone de altura conhecida).
2. Use **Calibrar** sobre essa medida e digite o valor em cm.
3. Meça com **Distância** outra coisa de tamanho conhecido e confira se bate.
4. Use **Ângulo** com 3 toques (o do meio é o vértice) e **Linha** para inclinações.
5. **Salvar análise** baixa um `.analise.json`; **Abrir análise** carrega de volta. A análise também fica guardada no navegador e volta sozinha ao reabrir o mesmo vídeo.

## Testes automáticos
```powershell
npm test
```
Testa as contas de geometria e o formato do arquivo de análise.

## Arquivos
- `index.html`: estrutura da página.
- `src/main.js`: lógica do player.
- `src/frames.js`: contas de quadros e tempo (sem interface).
- `src/annotations.js`: camada de desenho (canvas) sobre o vídeo.
- `src/geometry.js`: contas de distância, ângulo e calibração.
- `src/analysis.js`: formato do arquivo de análise (veja `docs/formato-analise.md`).
- `public/sw.js`: service worker que permite abrir sem internet.
