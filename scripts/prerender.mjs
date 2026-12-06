import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import { metadata } from './seo.mjs';

const template = await readFile('dist/index.html', 'utf8');
if (
  !template.includes('<!-- SEO_START -->') ||
  !template.includes('<!-- PRERENDER_CONTENT -->')
)
  throw new Error('Missing prerender template markers');
const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'));
const server = await createServer({
  // Build-time SSR must never overwrite the live dev server's dependency cache.
  cacheDir: '.tools/vite-prerender',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  resolve: {
    alias: {
      'page-flip': new globalThis.URL(
        '../node_modules/page-flip/dist/js/page-flip.module.js',
        import.meta.url
      ).pathname
    }
  },
  ssr: { noExternal: ['page-flip'] },
  envDir: false,
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] }
});
const htmlPages = [];
try {
  const { App } = await server.ssrLoadModule('/src/main.tsx');
  const { default: CatalogViewer } = await server.ssrLoadModule(
    '/src/CatalogViewer.tsx'
  );
  for (const [path, Component, file] of [
    ['/', App, 'dist/index.html'],
    ['/catalog', CatalogViewer, 'dist/catalog/index.html']
  ]) {
    let body = renderToString(createElement(Component));
    for (const [source, entry] of Object.entries(manifest)) {
      if (source.startsWith('src/') && !entry.isEntry && !entry.isDynamicEntry)
        body = body.replaceAll('/' + source, '/' + entry.file);
    }
    if (/\/(?:src|@fs)\//.test(body))
      throw new Error('Unresolved source asset URL in prerender output');
    let html = template
      .replace(
        /<!-- SEO_START -->[\s\S]*?<!-- SEO_END -->/,
        '<!-- SEO_START -->' + metadata(path) + '<!-- SEO_END -->'
      )
      .replace('<!-- PRERENDER_CONTENT -->', body);
    if (path === '/catalog') {
      const styles = manifest['src/CatalogViewer.tsx']?.css || [];
      html = html.replace(
        '</head>',
        styles
          .map((css) => `<link rel="stylesheet" href="/${css}" />`)
          .join('\n') + '\n</head>'
      );
    }
    html = html.replace(
      '</body>',
      '<noscript><style>.animated-why-heading__word{opacity:1;transform:none}.animated-why-heading__sunlight::after,.quote-request__form,.catalog-viewer__state[role=status]{display:none}</style></noscript>\n</body>'
    );
    if (path === '/catalog') await mkdir('dist/catalog', { recursive: true });
    await writeFile(file, html);
    htmlPages.push(html);
  }
} finally {
  await server.close();
}
const notFound = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,follow"><title>Page Not Found | Pass Blinds</title><style>@font-face{font-family:Manrope;src:url('/fonts/manrope-v23-5.woff2') format('woff2');font-weight:400;font-display:swap}body{margin:0;padding:12vh 24px;background:#faf9f7;color:#2e2e2e;font:16px/1.6 Manrope,Arial,sans-serif}main{max-width:640px;margin:auto}h1{font-size:clamp(2rem,7vw,3rem);line-height:1.15}a{color:inherit;text-underline-offset:4px}</style></head><body><main><p>PASS BLINDS</p><h1>Page not found.</h1><p>The page you requested could not be found.</p><p><a href="/">Return home</a> · <a href="/catalog">Browse the catalog</a></p></main></body></html>`;
await writeFile('dist/404.html', notFound);
const hashes = [
  ...new Set(
    htmlPages.flatMap((html) =>
      [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
        .filter((m) => m[1].trim())
        .map(
          (m) =>
            "'sha256-" +
            createHash('sha256').update(m[1]).digest('base64') +
            "'"
        )
    )
  )
];
let apache = await readFile('public/.htaccess', 'utf8');
apache = apache.replace(
  /script-src 'self'[^;]*/,
  "script-src 'self' " + hashes.join(' ')
);
await writeFile('dist/.htaccess', apache);
globalThis.console.log(
  'Prerendered homepage/catalog with route metadata, static content, 404 document and inline-script CSP hashes.'
);
