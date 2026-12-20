# Kinovea Mobile

Versão gratuita e open source, para celular, de análise de movimento em vídeo (inspirada no Kinovea). Projeto de pesquisa da UERJ, pensado para alunos de Educação Física de universidades públicas.

## Idioma
- Conversas, README, comentários e mensagens de commit em português do Brasil.
- Nomes de variáveis, funções e arquivos em inglês.
- Quem mantém o projeto está aprendendo JavaScript: prefira código simples e comentado, sem abstrações desnecessárias.

## Stack
- `app/`: PWA em HTML, JavaScript e Canvas, empacotado com Vite. Sem framework no início.
- `server/`: API em Python com FastAPI (Fase 3). Banco SQLite no início. ffmpeg/ffprobe para ler fps e converter HEVC para H.264.
- Licença GPLv3. Dar crédito ao Kinovea original (GPLv2) e não copiar código dele sem manter a GPL.

## Regras de produto
- Análise a no mínimo 120 fps. Vídeos de câmera lenta guardam metadados que mudam a velocidade de reprodução: nunca confiar só no fps do arquivo; o app tem um campo "fps de captura" confirmado pelo usuário.
- Avanço quadro a quadro com `requestVideoFrameCallback`; testar com vídeo real de Android (Galaxy S25 FE, 240 fps, HEVC) e de iPhone antes de dar uma fase por concluída.
- Android primeiro, iOS depois (sem iPhone na equipe; contar com testador externo).
- Modo local-first: vídeo e anotações ficam no aparelho (IndexedDB) e o servidor é opcional.
- Os vídeos mostram pessoas: nada de enviar vídeo a serviços externos sem decisão do comitê de ética (LGPD).

## Como rodar
- App: `cd app && npm install && npm run dev -- --host` (porta 5173).
- Servidor (Fase 3): `cd server && py -m venv .venv && .venv\Scripts\activate && pip install -r requirements.txt && uvicorn main:app --reload`.
- O ambiente de desenvolvimento do mantenedor é Windows com PowerShell.

## Fluxo de trabalho
- Uma branch por tarefa; mudanças entram por pull request, que o mantenedor revisa.
- Não commitar vídeos nem dados de alunos. Vídeos de teste ficam fora do repositório.
- Fases do roadmap: 0 descoberta, 1 player, 2 anotação e medição, 3 servidor, 4 versão 1.0.
