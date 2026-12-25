# Admin photo uploads and CSP

Editorial covers and other presigned photo uploads are sent directly to
`https://storage-1512.s3hoster.by` using PUT. Allowing `api.coffeepeek.by`
or adding the storage to `img-src` does not permit these uploads: the origin
must appear explicitly in `connect-src` in `vercel.json`.

`npm run build` runs `check:upload-csp` before compiling. `npm test` also runs
regression tests for missing upload permissions. These run in frontend CI,
and the build check runs in Vercel. When intentionally changing the storage
origin, update the CSP and its checked origin together, and verify storage CORS
for the admin domain, PUT, Content-Type and x-amz-tagging.

Ship fixes through main before production deployment. Deploying a feature branch
alone leaves the next main deployment free to overwrite the fix. After deployment,
verify the CSP header served by https://platform-admin.coffeepeek.by.
