import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AppProviders, AppShell } from './App';

/**
 * Build-time only (scripts/prerender-home.mjs): the HTML that index.tsx hydrates on
 * static routes, in the default dark theme.
 */
export async function renderPage(path: string): Promise<string> {
  // The first pass only starts loading the lazy page; once loaded it renders synchronously.
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const html = renderToString(
      <AppProviders><StaticRouter location={path}><AppShell prerendered /></StaticRouter></AppProviders>,
    );
    if (!html.includes('<!--$!-->')) return html;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Prerendering ${path} never finished loading its page`);
}
