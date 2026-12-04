import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/**
 * What the packaged app may reach. The guidelines the display CSS and the
 * export pipeline rely on (KaTeX from jsDelivr, Google Fonts) stay; the dev
 * server's localhost origins and the inline-script allowance do not.
 */
const PRODUCTION_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com",
  "media-src 'self' data: blob:",
  "connect-src 'self' http://localhost:11434 https://api.github.com https://raw.githubusercontent.com https://generativelanguage.googleapis.com https://openrouter.ai",
].join('; ');

/** Replace the dev policy in `index.html` with the strict one, in the build only. */
function productionCsp(): Plugin {
  return {
    name: 'zine-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta http-equiv="Content-Security-Policy" content=")[^"]*(")/,
        (_match, open: string, close: string) => `${open}${PRODUCTION_CSP}${close}`,
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), productionCsp()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  server: {
    // HMR can be disabled with DISABLE_HMR=true when a watcher keeps reloading
    // the app mid-edit.
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: {
      // Notes are persisted as real files; saving should NOT reload the app.
      ignored: ['**/vault/**', '**/vaults/**', '**/.zine-vaults.json'],
    },
    proxy: {
      "/api": {
        target: "http://localhost:5174",
        changeOrigin: true,
      },
    },
  },
});
