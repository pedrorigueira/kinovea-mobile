# Design do app

Referências: Nubank (listas simples, ação principal em destaque), Headspace (botões grandes e redondos, tom amigável), Atoms (um número grande como foco da tela) e Clubhouse (botões em pílula, painéis que sobem de baixo).

## Princípios
- **Tela clara**, porque o app é usado na quadra, muitas vezes ao sol. O vídeo é o único bloco escuro, para a imagem ter contraste.
- **Uma ação principal por tela.** No início, "Abrir vídeo". Na análise, avançar quadro a quadro.
- **Tudo ao alcance do polegar**: controles e ferramentas ficam embaixo, e a tela de análise cabe sem rolar.
- **Perguntar só o essencial**: o fps de captura é confirmado ao abrir um vídeo novo, porque sem ele o tempo real fica errado.
- **Avisos curtos** no rodapé (toast) em vez de textos fixos na tela.

## Cores (`src/style.css`)
| Nome | Cor | Uso |
| --- | --- | --- |
| `--paper` | `#F2F3F5` | fundo |
| `--surface` | `#FFFFFF` | cartões, botões |
| `--ink` | `#17172B` | texto, botão de tocar |
| `--ink-soft` | `#5C5F73` | texto secundário |
| `--primary` | `#4B33E8` | ação principal, ferramenta ativa |
| `--primary-soft` | `#EBE8FF` | seleção, avisos |

Os desenhos sobre o vídeo usam cores próprias, fortes, para aparecer em qualquer imagem (ver `src/annotations.js`).

## Tipos
- **Bricolage Grotesque**: títulos e o número do quadro.
- **Figtree**: todo o resto.

As duas são OFL e vêm empacotadas no app (`@fontsource-variable`), então funcionam sem internet.
