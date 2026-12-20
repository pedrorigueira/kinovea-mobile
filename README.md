# Kinovea Mobile

Análise de movimento em vídeo no celular, gratuita e de código aberto, para alunos e professores de Educação Física de universidades públicas. Projeto de pesquisa da UERJ, inspirado no [Kinovea](https://www.kinovea.org/).

**Status:** em início (Fase 0/1). Primeiro alvo: Android; iOS depois.

## O que o MVP vai fazer
- Importar um vídeo gravado em câmera lenta (120 ou 240 fps) no celular.
- Reproduzir em câmera lenta e avançar quadro a quadro.
- Desenhar linhas e texto, medir ângulos e distâncias (com calibração).
- Salvar a análise e abri-la em um navegador de PC.

## Estrutura
- `app/`: aplicativo web progressivo (PWA).
- `server/`: servidor FastAPI (fase futura).
- `docs/`: documentação e decisões.

## Como contribuir
Veja `CLAUDE.md` para as regras do projeto e como rodar o ambiente.

## Licença
GPLv3. Veja `LICENSE`.
