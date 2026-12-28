import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { renderHomePage } from '../api/public-page.mjs';

const shell = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = shell.match(/<script>([\s\S]*?)<\/script>/)[1];

function start(storageFails = false) {
  const classes = new Set();
  const context = {
    document: { documentElement: {
      classList: { add: name => classes.add(name), remove: name => classes.delete(name), toggle() {} },
      setAttribute() {},
    } },
    window: { addEventListener(name, listener, capture) {
      assert.equal(name, 'error');
      assert.equal(capture, true);
      this.onError = listener;
    } },
    localStorage: { getItem() { if (storageFails) throw new Error('Storage blocked'); return 'dark'; } },
    HTMLScriptElement: class {},
  };
  runInNewContext(bootstrap, context);
  return { classes, context };
}

test('server HTML stays visible instead of the empty root until React replaces it', () => {
  const html = renderHomePage(shell);
  assert.match(html, /id="server-rendered-content"/);
  assert.ok(html.indexOf('id="server-rendered-content"') < html.indexOf('<div id="root"></div>'));
  assert.match(shell, /#app-startup\s*\{\s*display: none/);
  assert.match(shell, /#server-rendered-content ~ #root \{ display: none; \}/);
  assert.doesNotMatch(shell, /\.app-js #server-rendered-content/);
  assert.match(shell, /\.app-js #app-startup \{ display: flex; \}/);
  assert.doesNotMatch(shell.match(/<html[^>]*>/)[0], /app-js/);
  assert(start().classes.has('app-js'));
  assert(start(true).classes.has('app-js'));
});

test('entry module and runtime failures restore readable server content; image failures keep the loader', () => {
  for (const failure of ['module', 'runtime', 'image']) {
    const { classes, context } = start();
    const script = new context.HTMLScriptElement();
    script.type = 'module';
    context.window.onError({ target: failure === 'module' ? script : failure === 'runtime' ? context.window : { tagName: 'IMG' } });
    assert.equal(classes.has('app-js'), failure === 'image', failure);
  }
});

test('the content security policy allows the inline script of every page', async () => {
  const policies = await Promise.all(['../vercel.json', '../api/public-page.mjs'].map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  const support = await readFile(new URL('../support.html', import.meta.url), 'utf8');
  const inlineScript = /<script(?: type="text\/javascript")?>([\s\S]*?)<\/script>/g;
  for (const [, script] of [...shell.matchAll(inlineScript), ...support.matchAll(inlineScript)]) {
    // The HTML parser normalizes CRLF even when Git checks out the file on Windows.
    const hash = `'sha256-${createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64')}'`;
    for (const policy of policies) assert.ok(policy.includes(hash), hash);
  }
});
