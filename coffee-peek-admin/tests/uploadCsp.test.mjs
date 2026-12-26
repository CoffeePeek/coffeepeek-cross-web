import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assertUploadCsp, uploadOrigin } from '../scripts/check-upload-csp.mjs';

const config = value => ({ headers: [{ source: '/(.*)', headers: [
  { key: 'Content-Security-Policy', value },
] }] });

test('the production admin config allows direct photo uploads', () => {
  assertUploadCsp(JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')));
});
test('removing the storage origin blocks the release', () => {
  assert.throws(() => assertUploadCsp(config("connect-src 'self' https://api.coffeepeek.by")), /connect-src/);
});
test('an image permission or broad wildcard cannot mask a missing upload permission', () => {
  for (const policy of [`img-src ${uploadOrigin}; connect-src 'self'`, 'connect-src https:', 'connect-src *']) {
    assert.throws(() => assertUploadCsp(config(policy)), /connect-src/);
  }
});
test('a missing CSP or an additional restrictive policy blocks the release', () => {
  assert.throws(() => assertUploadCsp({}), /global/);
  const multiple = config(`connect-src 'self' ${uploadOrigin}`);
  multiple.headers[0].headers.push({ key: 'content-security-policy', value: "connect-src 'self'" });
  assert.throws(() => assertUploadCsp(multiple), /connect-src/);
});
test('a later duplicate directive cannot override the browser-effective restriction', () => {
  assert.throws(() => assertUploadCsp(config(`connect-src 'self'; connect-src ${uploadOrigin}`)), /connect-src/);
});
