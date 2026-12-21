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

## Como testar a Fase 4
1. **Arrastar pontos:** em **Navegar**, arraste a bolinha de qualquer desenho para corrigi-lo.
2. **Trajetória:** calibre, escolha **Trajetória** e toque na mesma parte do corpo (o quadril, por exemplo) a cada quadro. O vídeo avança sozinho ("Pula 4 quadros" muda o passo). Toque em **Concluir** e veja a velocidade.
3. **Cronômetro:** pare no quadro em que o pé sai do chão, toque em **Marcar início**, avance até o quadro em que ele volta e toque em **Marcar fim**. O app mostra o tempo e a altura estimada do salto.
4. **Marcações** (ícone de lista no alto): toque numa linha para ir ao quadro, apague com a lixeira e baixe a planilha CSV.
5. **Modo avaliador** (em "Mais opções"): aparece a ferramenta **Comentar** e, em Marcações, **Dar nota e parecer**.

## Testes automáticos
```powershell
npm test
```
Testa as contas de geometria, velocidade e tempo, a lista de marcações, a planilha e o formato do arquivo de análise.

## Arquivos
- `index.html`: estrutura da página.
- `src/main.js`: lógica do player.
- `src/frames.js`: contas de quadros e tempo (sem interface).
- `src/annotations.js`: camada de desenho (canvas) sobre o vídeo.
- `src/geometry.js`: contas de distância, ângulo e calibração.
- `src/analysis.js`: formato do arquivo de análise (veja `docs/formato-analise.md`).
- `src/kinematics.js`: velocidade da trajetória, tempo entre quadros e altura de salto.
- `src/summary.js`: textos da lista de marcações.
- `src/export.js`: planilha CSV no padrão brasileiro (`;` e vírgula decimal).
- `src/icons.js`: ícones em SVG.
- `public/sw.js`: service worker que permite abrir sem internet.
