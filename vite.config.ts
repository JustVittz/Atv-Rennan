import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { localAiPlugin } from './server/api.mjs';

export default defineConfig(({ mode }) => ({
  plugins: [react(), localAiPlugin(loadEnv(mode, '.', 'LLM_'))],
  server: {
    host: '127.0.0.1',
    port: 5188,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
}));
