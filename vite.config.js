import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: {
    allowedHosts: ['.ngrok-free.dev'],
  },
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        tarot: 'tarot.html',
      },
    },
  },
});
