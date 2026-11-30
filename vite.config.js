import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  root: path.resolve(__dirname),
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    watch: {
      ignored: [
        '**/server/**',
        '**/ipfs_store/**',
        '**/.env*',
      ],
    },
    proxy: {
      '/upload': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/ipfs': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
    fs: {
      allow: [path.resolve(__dirname)],
    },
  },
});
