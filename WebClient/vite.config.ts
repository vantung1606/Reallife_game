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

// The API and the browser share one origin, so no CORS rules are needed.
const api = process.env.REALM_API ?? 'http://127.0.0.1:8090';
export default defineConfig({
  plugins: [preact(), adminRoute],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': api, '/ws': { target: api.replace('http', 'ws'), ws: true } } },
  build: { rollupOptions: { input: { main: 'index.html', admin: 'admin.html', showcase: 'showcase.html', vehicles: 'vehicles.html', architecture: 'architecture.html' } }, target: 'es2022', assetsDir: 'build', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }
});
