import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Cross-origin isolation lets onnxruntime-web use multi-threaded WASM. Without these headers
// (e.g. on a static host that can't set them) it silently falls back to a single thread.
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  server: { port: 3000, host: '0.0.0.0', headers: isolation },
  preview: { headers: isolation },
  plugins: [react()],
  // onnxruntime-web loads its WASM glue from /ort/ at runtime (see lib/imageModel.ts); don't pre-bundle it.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
