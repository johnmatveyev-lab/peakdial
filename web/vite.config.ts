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
        aiScan: resolve(__dirname, 'ai-scan.html'),
        audit: resolve(__dirname, 'audit.html'),
        aeoGeo: resolve(__dirname, 'aeo-geo.html'),
        aiUsage: resolve(__dirname, 'ai-usage.html')
      },
      output: {
        manualChunks: { three: ['three'] }
      }
    }
  }
});
