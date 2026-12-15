import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        aiUsage: resolve(__dirname, 'ai-usage.html')
      },
      output: {
        manualChunks: { three: ['three'] }
      }
    }
  }
});
