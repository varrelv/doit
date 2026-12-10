import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// UI preview for the doit revision. Reuses the real engine and sample data from ../src (read-only).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@doit': fileURLToPath(new URL('../src', import.meta.url)),
    },
  },
  server: { host: true, port: 5175, strictPort: true, fs: { allow: ['..'] } },
});
