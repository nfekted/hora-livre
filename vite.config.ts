import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' faz o build funcionar em qualquer caminho do GitHub Pages
// (ex.: usuario.github.io/hora-livre/) sem configurar o nome do repositório.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
  },
});
