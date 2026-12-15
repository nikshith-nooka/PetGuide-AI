import path from 'path';
import { createHash } from 'crypto';
import { readFileSync, writeFileSync } from 'fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Cross-origin isolation lets onnxruntime-web use multi-threaded WASM. Without these headers
// (e.g. on a static host that can't set them) it silently falls back to a single thread.
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// Files from public/ that belong to the offline app shell. The image models (.onnx) and their engine (.wasm) are
// left out on purpose: they are 15-57 MB each, saved only when the owner uses or downloads them (lib/imageModel.ts).
const SHELL_PUBLIC = ['/', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png',
  '/icons/maskable-512.png', '/icons/apple-touch-icon.png', '/media/welcome.mp4', '/media/welcome-poster.jpg',
  '/media/collage-dog.jpg', '/media/collage-cat.jpg', '/media/collage-rabbit.jpg',
  '/models/breeds.json', '/models/breeds_hq.json', '/models/skin.json', '/models/symptoms_v2.json'];

const sha256 = (data: string | Buffer, enc: 'hex' | 'base64' = 'hex') => createHash('sha256').update(data).digest(enc);

/** Production build only: a Content-Security-Policy for index.html, and the precache list + version for sw.js.
 *  The policy allows only this origin, WebAssembly compilation (the image models), data:/blob: images (pet photos,
 *  the poster) and the one inline script (the theme, by hash). See README, "Content Security Policy". */
function offlineBuild(): Plugin {
  let outDir = 'dist';
  const assets: string[] = [];
  return {
    name: 'petguide-offline',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${sha256(m[1], 'base64')}'`);
        const csp = [
          "default-src 'self'", `script-src 'self' 'wasm-unsafe-eval' ${inline.join(' ')}`, "style-src 'self'",
          "img-src 'self' data: blob:", "media-src 'self'", "font-src 'self' data:", "connect-src 'self'", "worker-src 'self' blob:",
          "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
      },
    },
    generateBundle(_, bundle) {
      for (const f of Object.keys(bundle)) if (f !== 'index.html' && !f.endsWith('.wasm') && !f.endsWith('.map')) assets.push(`/${f}`);
    },
    closeBundle() {
      const list = [...SHELL_PUBLIC, ...assets.sort()];
      // Hashed asset names change with their content; public files keep their names, so hash what they contain.
      const version = sha256(list.join('\n') + SHELL_PUBLIC.map(f => sha256(readFileSync(path.join(outDir, f === '/' ? 'index.html' : f)))).join('')).slice(0, 12);
      const sw = path.join(outDir, 'sw.js');
      writeFileSync(sw, `self.__PRECACHE = ${JSON.stringify(list)};\nself.__VERSION = '${version}';\n${readFileSync(sw, 'utf8')}`);
    },
  };
}

export default defineConfig({
  server: { port: 3000, host: '0.0.0.0', headers: isolation },
  preview: { headers: isolation },
  plugins: [react(), offlineBuild()],
  // onnxruntime-web loads its WASM glue from /ort/ at runtime (see lib/imageModel.ts); don't pre-bundle it.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
