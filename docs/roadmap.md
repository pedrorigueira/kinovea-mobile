# Roadmap

O que já está pronto e o que vem depois. As fases seguem o `CLAUDE.md`.

## Pronto
- **Fase 1, player:** abrir vídeo, câmera lenta, avanço quadro a quadro, "fps de captura".
- **Fase 2, anotação e medição:** linha, distância, ângulo, texto, calibração, salvar e abrir `.analise.json`.
- **Plano B (no lugar da Fase 3):** sem servidor. O professor arrasta vídeo e análise para o site no PC, publicado no GitHub Pages.
- **Redesenho da experiência:** tela inicial, painéis que sobem de baixo, ferramentas no alcance do polegar.
- **Fase 4, primeiros recursos:**
  - arrastar pontos para corrigir desenhos;
  - trajetória de um ponto do corpo com velocidade em m/s;
  - cronômetro entre dois quadros, com altura de salto pelo tempo de voo;
  - lista de marcações, com ir ao quadro e apagar;
  - planilha CSV (Excel e Google Planilhas);
  - modo avaliador: comentários no vídeo, nota e parecer.

## Próximas ideias
- **Comparar dois vídeos** lado a lado, sincronizados por um quadro escolhido (antes e depois, aluno e modelo).
- **Zoom no vídeo** com dois dedos, para marcar pontos com mais precisão.
- **Gráfico da trajetória** (velocidade ao longo do tempo) na lista de marcações.
- **Rastreamento automático** de um ponto, para não precisar tocar quadro a quadro.
- **Esqueleto automático** (pose) com MediaPipe, rodando no próprio aparelho.

## No radar: celular e PC em tempo real
Pedido em 21/12/2026: o professor ver no PC, ao vivo, o que o aluno marca no celular. Fica para depois, mas a ideia é esta:

- **Como:** WebRTC, que liga o celular direto ao PC (ponto a ponto). Só as marcações e o quadro atual viajam, e o vídeo continua em cada aparelho. Isso respeita a regra de não enviar vídeo a serviços externos.
- **O que falta resolver:** para os dois aparelhos se acharem é preciso uma troca inicial de "endereços" (sinalização). Opções a testar:
  1. QR code: o PC mostra um código, o celular lê e responde. Sem servidor, mas com dois passos manuais.
  2. Um servidor pequeno só de sinalização, que não vê vídeo nem marcações. Precisa de hospedagem e de aval do comitê de ética.
- **Limite conhecido:** em redes da universidade, o ponto a ponto às vezes é bloqueado e exige um servidor de retransmissão (TURN). Testar no Wi-Fi da UERJ antes de prometer.
- **Antes de começar:** decidir com o comitê de ética, porque o professor passa a ver dados do aluno ao vivo.
