import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
// Sheriff Barbershop - Фронтенд на порту 3002, бекенд на порту 8000
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Auto-generated build version for cache busting (updates on each build)
  const buildVersion = env.VITE_BUILD_VERSION || Date.now().toString();
  process.env.VITE_BUILD_VERSION = buildVersion;
  
  // Порт API бекенда из env или по умолчанию 8000 (main_combined.py использует 8000)
  const apiPort = env.VITE_API_PORT || '8000';
  const apiBaseUrl = env.VITE_API_BASE_URL || `http://localhost:${apiPort}`;

  return {
    base: './',
    plugins: [react()],
    server: {
      port: 3002, // Sheriff фронтенд на порту 3002
      host: true,
      allowedHosts: [
        'localhost',
        '127.0.0.1',
        /\.ngrok-free\.app$/,
        /\.ngrok\.io$/,
        /\.trycloudflare\.com$/,
      ],
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8001',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
  };
});
