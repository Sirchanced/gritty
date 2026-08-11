import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages is served from /gritty/; local dev stays at /
  base: command === 'build' ? '/gritty/' : '/',
  server: {
    open: true,
  },
}));
