import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'BREWER_');
  const proxy = { '/api': env.BREWER_API_TARGET || 'http://127.0.0.1:8787' };
  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
  };
});
