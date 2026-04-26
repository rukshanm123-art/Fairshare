import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Inside Docker, the backend is reachable via the service name "backend".
// From the host machine (local dev without Docker), use localhost:3001.
const backendUrl = process.env.VITE_BACKEND_INTERNAL_URL || 'http://backend:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: backendUrl,
        changeOrigin: true,
      },
      '/socket.io': {
        target: backendUrl,
        changeOrigin: true,
        ws: true,
      },
      '/uploads': {
        target: backendUrl,
        changeOrigin: true,
      },
    },
  },
});
