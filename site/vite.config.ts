import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Under GitHub Pages a repository is a folder of the site, so every address begins with its name. */
const base = '/plauderkiste/';

/** While somebody writes: every page is rendered anew when it is asked for. */
function pagesWhileWriting(): Plugin {
  return {
    name: 'guide-pages',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname.replace(base, '/').slice(1);
        try {
          if (path.startsWith('pictures/')) {
            response.setHeader('Content-Type', path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
            response.end(await readFile(here(`../docs/${path}`)));
            return;
          }
          const isPage = path === '' || /^([a-z-]+\/)+$/.test(path);
          if (!isPage && !path.endsWith('search.json')) return next();
          const { pages } = await server.ssrLoadModule('/src/render.tsx');
          const assets = { head: '', body: `<script type="module" src="${base}src/client.tsx"></script>` };
          const text = pages(() => assets).get(isPage ? `${path}index.html` : path);
          if (!text) return next();
          response.setHeader('Content-Type', isPage ? 'text/html; charset=utf-8' : 'application/json');
          response.end(isPage ? await server.transformIndexHtml(request.url ?? '/', text) : text);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  root: here('.'),
  base,
  // The icon of the application is the icon of the guide.
  publicDir: here('../apps/web/public'),
  // beside the interface of the application, which has 5173
  server: { port: 5174 },
  input: 'src/client.tsx',
  plugins: [react(), pagesWhileWriting()],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
