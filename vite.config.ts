import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { metadata } from './scripts/seo.mjs';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'passblinds-route-metadata',
      transformIndexHtml: {
        order: 'pre',
        handler: (html, context) =>
          html.replace(
            '<!-- ROUTE_METADATA -->',
            metadata(
              context.path.replace(/\/$/, '') === '/catalog' ? '/catalog' : '/'
            )
          )
      }
    }
  ],
  // Catalog-only dependencies must be ready before the first lazy navigation.
  optimizeDeps: { include: ['page-flip', 'pdfjs-dist'] },
  server: {
    fs: {
      strict: true,
      // Preserve Vite's default exclusions and keep the private PHP workspace private.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/server/**',
        '**/deployment/**',
        '**/.tools/**',
        '**/tests/**',
        '**/*.log'
      ]
    }
  },
  build: { sourcemap: false, emptyOutDir: true, manifest: true }
});
