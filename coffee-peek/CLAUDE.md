# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server at 0.0.0.0:5173
npm run build     # Production build via Vite
npm run preview   # Preview production build locally
```

Tests: `npm test` (Jest, `tests/*.test.ts`) and `npm run test:ssr` (node:test for `api/public-page.mjs`). No lint script; `eslint.config.js` exists but its packages aren't installed.

## Architecture

**CoffeePeek** is a React 19 SPA for discovering and reviewing coffee shops. It uses Vite + TypeScript with Vercel deployment (all routes rewrite to `/index.html` via `vercel.json`).

### State Management

Two layers:
1. **React Context** — `UserContext` (auth, roles), `ToastContext` (notifications)
2. **React Query v5** — all server state; configured in `src/lib/queryClient.ts` with staleTime=5min, gcTime=10min


### API Layer (`src/api/`)

All HTTP communication goes through `src/api/core/httpClient.ts` — a centralized client with interceptors for:
- Auto-injecting JWT access tokens
- Transparent token refresh on 401 responses
- Normalizing responses to `{ success, data, message }`

Token management is handled by `TokenManager` in `src/api/core/interceptors.ts` (access token in memory, refresh token in an HttpOnly cookie). API modules (`auth.ts`, `coffeeshop.ts`, `user.ts`, etc.) call the shared client — never `fetch` directly.

### Routing (`src/routes/`)

- `AppRoutes.tsx` — all route definitions; pages are lazy-loaded with `React.lazy()` + `Suspense`
- `ProtectedRoute.tsx` — wraps authenticated routes; reads from `UserContext`
- Public routes: `/`, `/login`, `/register`, `/privacy`, `/error`
- Protected routes: `/shops`, `/dashboard`, `/users/:userId`, `/coffee-shops/new`, etc.

### User Roles

Three roles: `User`, `Moderator`, `Admin`. Role-checking logic lives in `UserContext`. The `DashboardPage` routes to either `ModeratorPanel` or `AdminPanel` based on role.

### Key Patterns

- **Import alias:** `@/` maps to the project root (configured in `vite.config.ts` and `tsconfig.app.json`)
- **Query keys:** Feature-specific key factories (e.g., `coffeeShopKeys`, `reviewKeys`) are co-located with their query hooks in `src/hooks/queries/`
- **Skeletons:** Every data-fetching view has a matching skeleton component in `src/components/skeletons/`; see `src/components/skeletons/README.md` for usage
- **Design tokens:** `src/design-system/tokens.ts` is the only place for colours, text sizes and radii; `npm run design:sync` writes `tokens.css` (Tailwind 4 theme) and `tokens.json` (copied to the mobile repo). Default Tailwind colour/text/radius scales are off: use `bg-surface`, `text-callout`, `rounded-card`. Accent `#FACC15`, font Manrope, dark only. The app name is `coffeepeek.`

### Notable Files

| File | Purpose |
|------|---------|
| `src/App.tsx` | Root component — wraps providers (Query, User, Toast) |
| `src/api/core/httpClient.ts` | The single HTTP client; all API calls go through here |
| `src/api/core/interceptors.ts` | Token refresh logic and `TokenManager` |
| `src/contexts/UserContext.tsx` | Auth state, roles, and permission helpers |
| `src/lib/queryClient.ts` | React Query global configuration |
