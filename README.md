# Kinovea Mobile

Análise de movimento em vídeo no celular, gratuita e de código aberto, para alunos e professores de Educação Física de universidades públicas. Projeto de pesquisa da UERJ, inspirado no [Kinovea](https://www.kinovea.org/).

**Status:** Fases 1 e 2 prontas (player quadro a quadro, desenho e medição). Primeiro alvo: Android; iOS depois.

**Usar agora:** https://pedrorigueira.github.io/kinovea-mobile/ (abra no Chrome do celular e use "Adicionar à tela inicial").

## O que o MVP vai fazer
- Importar um vídeo gravado em câmera lenta (120 ou 240 fps) no celular.
- Reproduzir em câmera lenta e avançar quadro a quadro.
- Desenhar linhas e texto, medir ângulos e distâncias (com calibração).
- Salvar a análise e abri-la em um navegador de PC.

## Como o aluno e o professor trocam a análise (sem servidor)
1. O aluno grava em câmera lenta, abre o vídeo no app, desenha e mede.
2. Toca em **Salvar análise**, que baixa um arquivo `.analise.json`.
3. Manda o vídeo e o `.analise.json` ao professor (WhatsApp, Drive, e-mail).
4. O professor abre o mesmo endereço no PC e arrasta os dois arquivos para a página.

Os vídeos nunca passam pelo site: tudo é aberto direto do aparelho de cada um.

## Estrutura
- `app/`: aplicativo web progressivo (PWA).
- `server/`: servidor FastAPI (fase futura).
- `docs/`: documentação e decisões.
- `.github/workflows/pages.yml`: testa, compila e publica o app no GitHub Pages a cada merge na `main`.

## Como contribuir
Veja `CLAUDE.md` para as regras do projeto e como rodar o ambiente.

## Licença
GPLv3. Veja `LICENSE`.
