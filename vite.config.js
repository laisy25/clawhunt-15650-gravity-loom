import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 4000
  },
  server: {
    host: '127.0.0.1',
    port: 43150
  },
  preview: {
    host: '127.0.0.1',
    port: 43150
  }
});
