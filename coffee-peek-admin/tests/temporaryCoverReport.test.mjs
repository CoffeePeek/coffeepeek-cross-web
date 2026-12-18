import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReport, filterRows, verifyPhoto} from '../src/utils/temporaryCoverReport.ts';

test('dry-run schema, isolation, filters and exact image bytes', async () => {
  const hash = 'a'.repeat(64);
  const row = {row:1,shopId:'ShopOne',status:'candidate',reason:'ok',sha256:hash,credit:null,sourceUrl:'https://example.test/no-fetch',expiresAt:null};
  const raw = (rows = [row], summary = {candidate:1}) => JSON.stringify({schemaVersion:1,mode:'dry-run',asOf:'2026-12-18T13:00:00Z',batchId:'test',rows,summary});
  assert.equal(parseReport(raw()).rows.length, 1);
  assert.ok(!('sourceUrl' in parseReport(raw()).rows[0]));
  assert.throws(() => parseReport(raw().replace('dry-run','publish')));
  assert.throws(() => parseReport(raw([row,row],{candidate:2})));
  assert.throws(() => parseReport(raw([row],{candidate:0})));
  assert.throws(() => parseReport(raw([{...row,sha256:null}])));
  assert.equal(filterRows(parseReport(raw()), '  shopone ', 'candidate').length,1);
  assert.equal(filterRows(parseReport(raw()), '', 'invalid').length,0);
  const bytes = new TextEncoder().encode('abc');
  const file = new File([bytes], 'image.jpg', {type:'image/jpeg'});
  assert.equal(await verifyPhoto(file,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'),true);
  assert.equal(await verifyPhoto(file,hash),false);
  assert.equal(await verifyPhoto(new File([bytes],'a.svg',{type:'image/svg+xml'}),hash),false);
});
