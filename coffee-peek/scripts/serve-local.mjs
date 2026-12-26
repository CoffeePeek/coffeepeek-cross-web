// Production-like local check: dist/ + vercel.json rewrites + the public-page function.
// The API is proxied through /backend because it does not allow localhost origins.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import publicPage from '../api/public-page.mjs';
import sitemap from '../api/sitemap.mjs';

const API = 'https://api.coffeepeek.by';
const port = Number(process.env.PORT || 4180);
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const security = Object.fromEntries(config.headers.find(rule => rule.source === '/(.*)').headers
  .filter(header => header.key !== 'Strict-Transport-Security').map(header => [header.key, header.value]));

const rewrites = config.rewrites.map(({ source, destination }) => ({
  destination,
  pattern: new RegExp(`^${source.replaceAll('.', '\\.').replace(/\/:(\w+)\*|:(\w+)(\([^)]*\))?/g, (_, rest, name, group) =>
    rest ? `(?:/(?<${rest}>.*))?` : `(?<${name}>${group ? group.slice(1, -1) : '[^/]+'})`)}$`),
}));

async function file(path) {
  const target = normalize(join(dist, decodeURIComponent(path)));
  if (!target.startsWith(dist) || !(await stat(target).catch(() => null))?.isFile()) return null;
  return new Response(await readFile(target), { headers: { 'Content-Type': types[extname(target)] || 'application/octet-stream' } });
}

async function proxy(target, request, body) {
  const headers = new Headers();
  for (const name of ['accept', 'authorization', 'content-type', 'user-agent']) if (request.headers[name]) headers.set(name, request.headers[name]);
  const response = await fetch(target, { method: request.method, headers, body, redirect: 'manual' });
  const kept = new Headers(response.headers);
  ['content-encoding', 'content-length', 'transfer-encoding', 'connection'].forEach(name => kept.delete(name));
  return new Response([204, 304].includes(response.status) ? null : await response.arrayBuffer(), { status: response.status, headers: kept });
}

async function respond(request, body) {
  const url = new URL(request.url, `http://localhost:${port}`);
  if (url.pathname.startsWith('/backend/')) return proxy(API + url.pathname.slice(8) + url.search, request, body);
  const direct = await file(url.pathname === '/' ? '/index.html' : url.pathname);
  if (direct) return direct;
  for (const { pattern, destination } of rewrites) {
    const params = url.pathname.match(pattern)?.groups;
    if (!url.pathname.match(pattern)) continue;
    const target = new URL(destination.replace(/(?<=[/=]):(\w+)\*?/g, (_, name) => params?.[name] ?? ''), url);
    url.searchParams.forEach((value, key) => target.searchParams.append(key, value));
    if (target.origin !== url.origin) return proxy(target, request, body);
    if (target.pathname === '/api/public-page') return publicPage.fetch(new Request(target));
    if (target.pathname === '/api/sitemap') return sitemap.fetch(new Request(target));
    return await file(target.pathname) ?? new Response('Not found', { status: 404 });
  }
  return new Response('Not found', { status: 404 });
}

createServer(async (request, response) => {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const result = await respond(request, chunks.length ? Buffer.concat(chunks) : undefined);
    response.writeHead(result.status, { ...security, ...Object.fromEntries(result.headers) });
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(request.url, error);
    response.writeHead(502).end('Local server error');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
