// Configuração do Vite.
import { defineConfig } from 'vite';

export default defineConfig({
  // Caminhos relativos: o mesmo build funciona em localhost:5173/ e no GitHub Pages,
  // onde o app fica em https://pedrorigueira.github.io/kinovea-mobile/
  base: './',
});
