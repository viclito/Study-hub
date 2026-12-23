import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backendProxy = {
  '/api': {
    target: 'http://127.0.0.1:8080',
    changeOrigin: true,
  },
  '/ws': {
    target: 'ws://127.0.0.1:8080',
    ws: true,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: backendProxy,
    watch: {
      ignored: ['**/desktop-release/**', '**/android/**'],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5173,
    proxy: backendProxy,
  },
});
