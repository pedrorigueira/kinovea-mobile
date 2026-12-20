# app

PWA do Kinovea Mobile: abre um vídeo do celular, toca em câmera lenta e avança quadro a quadro.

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

## Arquivos
- `index.html`: estrutura da página.
- `src/main.js`: lógica do player.
- `src/frames.js`: contas de quadros e tempo (sem interface).
- `public/sw.js`: service worker que permite abrir sem internet.
