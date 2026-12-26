// Renders the 3D coffee gear used on the site. Needs Chrome with a GPU.
//   node scripts/coffee-3d/render.mjs <output dir> [samples] [name,name…] [scale]
// PNGs come out untrimmed; public/images/call/3d holds the trimmed WebP versions.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const here = new URL('./', import.meta.url), root = new URL('../../', here);
const [out = 'renders', spp = '64', only = '', scale = '1'] = process.argv.slice(2);
// cam: yaw, pitch, distance, target height
const gear = { bean: [0, .32, .30, 7.6, 0], 'bean-side': [0, 1.05, .42, 7.6, 0], cup: [1, .25, .3, 12.5, -.08], v60: [2, .5, .42, 11, .15], aeropress: [3, .4, .3, 14, .15], chemex: [4, .35, .22, 13.5, .06], cezve: [5, .5, .42, 17, .1], moka: [6, .45, .28, 13, .05], bag: [7, -.35, .12, 13, 0], portafilter: [8, .5, .55, 14.5, -.1], cappuccino: [9, -.5, .60, 12, -.08], library: [10, .5, .35, 10, 0], word: [11, 0, 0, 18.3, -.06],
  // The name in lower case; the home page uses word-cup, the other three are the variants it was chosen from.
  'word-gold': [12, 0, 0, 21.5, .06], 'word-eyes': [13, 0, 0, 21.5, .06], 'word-latte': [14, 0, 0, 21.5, .06], 'word-cup': [15, 0, 0, 21.5, .06] };
const jobs = Object.entries(gear).map(([name, [obj, ...cam]]) => ({ name, obj, cam, w: name.startsWith('word') ? 2000 : 900, h: name === 'word' ? 1000 : name.startsWith('word') ? 1200 : 900 }))
  .filter(job => !only || only.split(',').includes(job.name)).map(job => ({ ...job, spp: +spp, w: job.w * scale | 0, h: job.h * scale | 0 }));
await mkdir(out, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'coffee-3d-'));
const body = request => new Promise(done => { const parts = []; request.on('data', part => parts.push(part)).on('end', () => done(Buffer.concat(parts))); });
let chrome;
const server = createServer(async (request, response) => {
  const path = request.url;
  if (path === '/') return response.setHeader('content-type', 'text/html').end(await readFile(new URL('scene.html', here)));
  if (path === '/scene.glsl') return response.end(await readFile(new URL('scene.glsl', here)));
  if (path === '/jobs') return response.end(JSON.stringify(jobs));
  if (/^\/fonts\/[\w-]+\.woff2$/.test(path)) return response.end(await readFile(new URL(`public${path}`, root)));
  if (path === '/log') { console.log(String(await body(request))); return response.end(); }
  if (path.startsWith('/save/')) { await writeFile(join(out, `${path.slice(6)}.png`), await body(request)); return response.end(); }
  if (path === '/done') { response.end(); chrome.kill(); return; }
  response.writeHead(404).end();
}).listen(0, '127.0.0.1', () => {
  chrome = spawn(process.env.CHROME || 'google-chrome-stable', ['--headless=new', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--no-first-run', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
  chrome.on('exit', async () => { server.close(); await rm(profile, { recursive: true, force: true }).catch(() => {}); });
});
