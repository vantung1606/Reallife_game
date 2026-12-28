import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

const adminRoute: Plugin = {
  name: 'realm-admin-route',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/admin' || req.url === '/admin/') req.url = '/admin.html';
      next();
    });
  }
};

/** Puts a packed copy beside every file that gains from it; the server hands that one out (GameClient.cs). Pictures and fonts are packed already. */
const packed: Plugin = {
  name: 'realm-packed', apply: 'build',
  closeBundle() {
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, e.name); if (e.isDirectory()) { walk(path); continue; } if (!/\.(js|css|bin|json|svg|html|webmanifest)$/.test(e.name)) continue;
        const file = readFileSync(path); if (file.length < 1024) continue; const small = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: /\.(js|css)$/.test(e.name) ? 11 : 9, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } }); if (small.length < file.length * 0.95) writeFileSync(path + '.br', small);
      }
    };
    walk(join(import.meta.dirname, 'dist'));
  }
};

/** Writes files.json: every file of the game with its fingerprint and size. The Android app keeps the game on the phone and fetches only what differs (Android/README.md). */
const listed: Plugin = {
  name: 'realm-listed', apply: 'build',
  closeBundle() {
    const root = join(import.meta.dirname, 'dist'), files: Record<string, [hash: string, size: number]> = {}, walk = (at: string) => {
      for (const e of readdirSync(join(root, at), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const path = at + e.name; if (e.isDirectory()) { walk(path + '/'); continue; } if (/\.(br|map)$|^(files\.json|admin|showcase|vehicles|architecture)/.test(path)) continue;
        const file = readFileSync(join(root, path)); files[path] = [createHash('sha256').update(file).digest('hex'), file.length];
      }
    };
    walk(''); writeFileSync(join(root, 'files.json'), JSON.stringify({ files }));
  }
};

// The API and the browser share one origin, so no CORS rules are needed.
const api = process.env.REALM_API ?? 'http://127.0.0.1:8090';
export default defineConfig({
  plugins: [preact(), adminRoute, listed, packed],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': api, '/ws': { target: api.replace('http', 'ws'), ws: true } } },
  build: { rollupOptions: { input: { main: 'index.html', admin: 'admin.html', showcase: 'showcase.html', vehicles: 'vehicles.html', architecture: 'architecture.html' } }, target: 'es2022', assetsDir: 'build', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }
});
