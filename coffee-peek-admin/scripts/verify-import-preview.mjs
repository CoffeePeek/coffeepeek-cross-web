import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined});
const origin = 'http://127.0.0.1:5174';
try {
  const page = await browser.newPage({viewport:{width:980,height:850}});
  const failures = [];
  page.on('pageerror', e => failures.push(e.message));
  await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.goto(origin+'/tests/browser/shop-editor.html');
  await page.getByRole('tab',{name:'Фото',exact:true}).click();
  await page.getByText('Проверить три фото до импорта',{exact:true}).click();
  const report = page.getByLabel('Отчёт проверки JSON');
  const input = page.getByLabel('Три фотографии');
  const list = page.getByRole('list',{name:'Локальный предпросмотр трёх фото'});
  const data = await page.evaluate(() => ['#fee89b','#835332','#574183'].map(c => {
    const canvas = document.createElement('canvas');canvas.width=96;canvas.height=64;
    const g=canvas.getContext('2d'); g.fillStyle=c; g.fillRect(0,0,96,64);
    return canvas.toDataURL('image/png').split(',')[1];
  }));
  const files=data.map((b,i)=>({name:'fixture-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(b,'base64')}));
  const shopId='00000000-0000-4000-8000-000000000100';
  const rows=files.map((f,i)=>({row:i+1,shopId,status:'candidate',reason:'synthetic',sha256:createHash('sha256').update(f.buffer).digest('hex'),credit:'test',expiresAt:null,source:'yandex_maps',position:i+1}));
  async function loadRows(variants) {
    await report.setInputFiles({name:'batch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({profile:'yandex-three',schemaVersion:1,mode:'dry-run',asOf:'2026-12-19T00:00:00Z',batchId:'test',summary:{candidate:3},rows:variants}))});
  }
  await loadRows(rows);
  await input.setInputFiles([files[2],files[0],files[1]]);
  await list.waitFor();
  assert.equal(await list.getByText('Яндекс Карты',{exact:true}).count(),3);
  assert.deepEqual(await list.getByRole('img').evaluateAll(async images=>Promise.all(images.map(async img => {await img.decode(); return [img.alt,img.naturalWidth,img.naturalHeight];}))),[1,2,3].map(n=>['Кандидат '+n+' из 3',96,64]));
  assert.deepEqual(await list.getByRole('img').evaluateAll(images=>images.map(img=>{
    const c=document.createElement('canvas'); c.width=c.height=1;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3));
  })), [[254,232,155],[131,83,50],[87,65,131]]);
  await mkdir('test-results/import-preview',{recursive:true});
  await list.screenshot({path:'test-results/import-preview/three-synthetic-photos.png'});
  const alert=page.locator('details').filter({has:report}).getByRole('alert');
  const variants=[
    [rows,[files[0],files[1],files[1]]],
    [rows.map((r,i)=>i===1?{...r,sha256:'f'.repeat(64)}:r),files],
    [rows.map(r=>({...r,shopId:'other-branch'})),files],
  ];
  for (const [manifest,selection] of variants) {
    await loadRows(manifest); await input.setInputFiles(selection);
    await alert.waitFor(); assert.equal(await list.count(),0);
  }
  assert.deepEqual(await page.evaluate(()=>window.__shopEditorFixture.requests.filter(r=>!['GET','HEAD'].includes(r.method) && r.path!=='/api/tokens')),[]);
  assert.deepEqual(failures,[]);
  console.log('Real Фото tab: three decoded PNGs in manifest order, three badges; duplicate, digest and branch errors atomic; no writes.');
} finally { await browser.close(); }
