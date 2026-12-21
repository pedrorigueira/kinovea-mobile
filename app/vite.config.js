// Configuração do Vite.
import { defineConfig } from 'vite';
import { passwordHash } from './src/password.js';

// Senha da área do avaliador. No GitHub ela vem do segredo REVIEWER_PASSWORD do repositório
// (Settings > Secrets and variables > Actions). No seu PC, sem o segredo, a senha é "avaliador".
// Só o hash vai para o app; a senha em si nunca aparece no código nem no site.
const reviewerPassword = process.env.REVIEWER_PASSWORD || 'avaliador';

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona em localhost:5173/ e no GitHub Pages,
  // onde o app fica em https://pedrorigueira.github.io/kinovea-mobile/
  base: './',
  define: {
    __REVIEWER_PASSWORD_HASH__: JSON.stringify(passwordHash(reviewerPassword)),
  },
});
