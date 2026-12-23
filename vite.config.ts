import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: './',
  plugins: [react({ jsxImportSource: '#i18n' })],
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true, headers: { 'Cache-Control': 'no-store' } },
  preview: { port: 4173, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, sourcemap: false, assetsInlineLimit: 4096 },
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'three', 'three-mesh-bvh', 'fflate', 'lucide-react', 'jspdf', '@dimforge/rapier3d-compat'],
  },
});
