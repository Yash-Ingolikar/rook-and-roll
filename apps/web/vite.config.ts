import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Online play in development: run `npm run dev:server` (the Worker on port 8787) next to `npm run dev`.
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } },
  },
});
