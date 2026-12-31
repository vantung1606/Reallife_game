import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

const adminRoute: Plugin = {
  name: 'realm-admin-route',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/admin' || req.url === '/admin/') req.url = '/admin.html';
      else if (req.url === '/privacy' || req.url === '/privacy/') req.url = '/privacy.html';
      else if (req.url === '/terms' || req.url === '/terms/') req.url = '/terms.html';
      else if (req.url === '/delete-account' || req.url === '/delete-account/') req.url = '/delete-account.html';
      else if (req.url === '/tiktok-studio' || req.url === '/tiktok-studio/') req.url = '/tiktok-studio.html';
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

/** What is in the asset files, for their addresses: a proxy or a browser that keeps an old file for hours must not hand it to a new game (net/files.ts). Every file of world/ by itself, the pieces of the people together. */
function marks(): Record<string, string> {
  const root = join(import.meta.dirname, 'public/assets'), out: Record<string, string> = {}, hash = (paths: string[]) => { const h = createHash('sha1'); for (const f of paths) h.update(readFileSync(f)); return h.digest('hex').slice(0, 10); };
  for (const f of readdirSync(join(root, 'world'), { withFileTypes: true })) if (f.isFile()) out[`/assets/world/${f.name}`] = hash([join(root, 'world', f.name)]);
  out['/assets/chibi/'] = hash(readdirSync(join(root, 'chibi'), { withFileTypes: true, recursive: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).sort()); return out;
}

// The API and the browser share one origin, so no CORS rules are needed.
const api = process.env.REALM_API ?? 'http://127.0.0.1:8090';
export default defineConfig({
  define: { __ASSETS__: process.env.VITEST ? '{}' : JSON.stringify(marks()) },
  plugins: [preact(), adminRoute, packed],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': api, '/ws': { target: api.replace('http', 'ws'), ws: true } } },
  build: { rollupOptions: { input: { main: 'index.html', admin: 'admin.html', showcase: 'showcase.html', vehicles: 'vehicles.html', architecture: 'architecture.html', tiktokStudio: 'tiktok-studio.html' } }, target: 'es2022', assetsDir: 'build', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }
});
