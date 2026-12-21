# Kinovea Mobile

Análise de movimento em vídeo no celular, gratuita e de código aberto, para alunos e professores de Educação Física de universidades públicas. Projeto de pesquisa da UERJ, inspirado no [Kinovea](https://www.kinovea.org/).

**Status:** player quadro a quadro, desenho e medição, revisão no PC e os recursos da Fase 4 (trajetória com velocidade, cronômetro, planilha e modo avaliador). Primeiro alvo: Android; iOS depois. Próximos passos em [`docs/roadmap.md`](docs/roadmap.md).

**Usar agora:** https://pedrorigueira.github.io/kinovea-mobile/ (abra no Chrome do celular e use "Adicionar à tela inicial").

## O que o app faz
- Importa um vídeo gravado em câmera lenta (120 ou 240 fps) no celular.
- Reproduz em câmera lenta e avança quadro a quadro.
- Desenha linhas e texto, mede ângulos e distâncias (com calibração).
- Segue um ponto do corpo quadro a quadro (trajetória) e calcula a velocidade em m/s.
- Cronometra o tempo real entre dois quadros e estima a altura de um salto pelo tempo de voo.
- Lista todas as marcações, leva ao quadro de cada uma e exporta uma planilha CSV.
- Modo avaliador: o professor comenta no vídeo, dá nota e parecer, e devolve no mesmo arquivo.
- Salva a análise e abre num navegador de PC.

## Como o aluno e o professor trocam a análise (sem servidor)
1. O aluno grava em câmera lenta, abre o vídeo no app, desenha e mede.
2. Toca em **Salvar análise**, que baixa um arquivo `.analise.json`.
3. Manda o vídeo e o `.analise.json` ao professor (WhatsApp, Drive, e-mail).
4. O professor abre o mesmo endereço no PC e arrasta os dois arquivos para a página.
5. Na **Área do avaliador** (botão no fim da tela inicial, com senha), o professor abre o trabalho, comenta, dá nota e parecer e salva. O aluno abre o arquivo devolvido e vê a avaliação em **Marcações**.

### Senha da área do avaliador
- A senha fica no segredo `REVIEWER_PASSWORD` do repositório (Settings > Secrets and variables > Actions). Para trocar, mude o segredo e rode de novo a publicação (aba Actions). Quem já entrou precisa digitar a senha nova.
- No PC de desenvolvimento, sem o segredo, a senha é `avaliador`.
- É uma porta, não um cofre: como o site não tem servidor, quem entende de programação consegue contorná-la. Ela serve para separar a área do professor, e nenhum dado fica no site.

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
