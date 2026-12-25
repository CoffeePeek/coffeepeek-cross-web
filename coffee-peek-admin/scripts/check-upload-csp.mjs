import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Presigned photo uploads use PUT directly to this storage origin, not to the API.
export const uploadOrigin = 'https://storage-1512.s3hoster.by';

export function assertUploadCsp(config) {
  const policies = (config.headers ?? [])
    .filter(rule => rule.source === '/(.*)')
    .flatMap(rule => rule.headers ?? [])
    .filter(header => header.key.toLowerCase() === 'content-security-policy');
  assert(policies.length > 0, 'Admin must define a global Content-Security-Policy');
  for (const policy of policies) {
    // Browsers use the first occurrence of a directive; multiple policies all apply.
    const connect = policy.value.split(';').map(part => part.trim().split(/\s+/))
      .find(tokens => tokens[0] === 'connect-src');
    assert(connect?.slice(1).includes(uploadOrigin),
      `Admin CSP connect-src must explicitly allow ${uploadOrigin} for presigned photo uploads`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assertUploadCsp(JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')));
  console.log('Admin upload CSP verified');
}
