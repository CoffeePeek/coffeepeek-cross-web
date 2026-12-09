# Repository Guidelines

## Project Structure & Module Organization

This repository contains two independent React 19, TypeScript, and Vite apps:

- `coffee-peek/`: public customer-facing website, informational landing/business/legal pages, read-only public coffee shop/check-in/profile viewers, and Vercel SSR functions (`api/`).
- `coffee-peek-admin/`: administration interface (`src/`) plus companion `browser-extension/` (built via `npm run extension:build`); backend contracts live in `docs/BACKEND-API-SPEC.md` within this app.

Each app organizes `src/` into `pages/`, `routes/`, `components/`, `api/`, `hooks/`, `contexts/`, and `utils/`. Static assets live in each app’s `public/`; the customer app also has `src/assets/`. Customer UI guidance lives in `coffee-peek/DESIGN-SYSTEM.md` and `src/design-system/`. Keep changes scoped to the relevant app.

## Build, Test, and Development Commands

Run commands inside `coffee-peek/` or `coffee-peek-admin/`; there is no root npm package.

- `npm ci`: install dependencies from the app’s committed lockfile.
- `npm run dev`: start Vite on port 5173 (customer) or 5174 (admin, also builds the browser extension via `predev`).
- `npm run build`: create the production bundle in `dist/` (admin also runs `tsc` and `extension:build`; customer also prerenders static HTML routes via `scripts/prerender-home.mjs`).
- `npm run preview`: serve the production build locally.
- `npm run typecheck`: run `tsc --noEmit` across `tsconfig.app.json`, `tsconfig.test.json`, and (`coffee-peek` only) `tsconfig.node.json`.
- `npm run design:check`: (`coffee-peek` only) verify `src/design-system/tokens.json` matches TypeScript tokens.

## Coding Style & Naming Conventions

Use TypeScript, functional React components, and two-space indentation. Match surrounding quote and semicolon conventions. Name components and pages in PascalCase, hooks with a `use` prefix, and utilities in camelCase.

Reuse Tailwind styles and existing design tokens. Route API requests through `src/api/core/httpClient.ts`; use React Query for server state and React Hook Form with Zod for forms. Vite’s `@` alias points to `src/` in the customer app but the app root in admin.

Neither app configures ESLint or Prettier in `package.json`; rely on TypeScript (`npm run typecheck`) and Jest suites.

## Testing Guidelines

Both apps run unit/integration suites with Jest (`npm test`, `*.test.ts` under `tests/`). `coffee-peek` additionally runs SSR/function tests via `npm run test:ssr` (`node --test tests/*.test.mjs`). Note that Jest mocks `src/api/core/apiConfig` when importing modules that read `import.meta.env`.

For changes, build, type-check, and run all test suites (`npm run typecheck`, `npm test`, and for `coffee-peek` also `npm run design:check` and `npm run test:ssr`). Manually verify affected routes, authentication, forms, and responsive layouts. Record results in the PR.

## Commit & Pull Request Guidelines

History mixes imperative summaries and prefixes such as `refactor:`. Prefer descriptive messages such as `fix: handle expired admin sessions`; avoid `*` messages.

PRs should identify the affected app, explain behavior changes, link relevant issues, list validation, and include screenshots for visual changes.

## Security & Configuration

Both apps provide `.env.example` with `VITE_*` configuration; keep local `.env` untracked. Never commit credentials or put secrets in `VITE_*` variables, which are exposed to the browser.
