# CoffeePeek Web Client

Monorepo containing the React 19 + TypeScript + Vite web applications for CoffeePeek.

## Client API contracts

- [Public addresses, catalogs, filters and moderation](coffee-peek/docs/PUBLIC-ADDRESSES-CONTRACT.md) — slug-based public API contract.
- [Check-ins](coffee-peek/docs/CHECK-IN-CONTRACT.md) — creation, pagination and date ranges under the same contract.
- [Admin backend API specification](coffee-peek-admin/docs/BACKEND-API-SPEC.md) — administrative APIs.

The customer application uses public slugs and inline canonical addresses. Administrative and internal APIs retain their internal IDs.

## Repository Structure

- `coffee-peek/` — public website, informational landing/business/legal pages, read-only public shop/check-in/profile viewers, static prerendered pages (`scripts/prerender-home.mjs`), and Vercel Edge/SSR functions (`api/`).
- `coffee-peek-admin/` — staff and owner administration interface, moderation workflows, analytics, and import tools.
- `coffee-peek-admin/browser-extension/` — companion Chrome/Chromium browser extension for link import enrichment (`npm run extension:build`).

## Environment Setup

There is no root npm package. Install dependencies and configure local environment variables separately in each app:

```bash
cd coffee-peek
cp .env.example .env
npm ci

cd ../coffee-peek-admin
cp .env.example .env
npm ci
```

Keep local `.env` files untracked and never put secrets in `VITE_*` variables.

## Scripts

Run inside `coffee-peek/`:

- `npm run dev` — start Vite dev server on port `5173`.
- `npm run typecheck` — check `tsconfig.app.json`, `tsconfig.node.json`, and `tsconfig.test.json`.
- `npm run design:check` — verify `src/design-system/tokens.json` matches TypeScript tokens.
- `npm test` — run Jest unit/integration tests (`tests/*.test.ts`).
- `npm run test:ssr` — run Node SSR/function tests (`tests/*.test.mjs`).
- `npm run build` — run Vite production build and static route prerendering.

Run inside `coffee-peek-admin/`:

- `npm run dev` — build the browser extension and start Vite dev server on port `5174`.
- `npm run typecheck` — check `tsconfig.app.json` and `tsconfig.test.json`.
- `npm test` — run Jest unit/integration tests (`tests/*.test.ts`).
- `npm run build` — run TypeScript check, build browser extension, and create Vite production bundle.

## CI

Pull requests and pushes affecting either app run `.github/workflows/frontend-validation.yml` (`npm ci`, `typecheck`, `design:check` for `coffee-peek`, `test`, `build`, and `test:ssr` for `coffee-peek`).
