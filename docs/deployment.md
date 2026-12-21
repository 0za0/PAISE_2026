# Deployment – Software Engineer Simulator (MVP)

Status: MVP implementation | 9 December 2026

The game is a static site (ADR 001/002). Hosting is **Cloudflare Workers with static assets on the Free plan: $0/month** (see `cloudflare-costs.md`). There is no Worker script, no backend and no secret in the repository.

## Tech stack (as implemented)

| Layer | Choice | Where |
|---|---|---|
| UI | React 19 + TypeScript (strict) | `src/components/`, `src/App.tsx` |
| Icons & fonts | lucide-react (tree-shaken), Inter + JetBrains Mono self-hosted via Fontsource (no external font CDN, CSP stays `'self'`) | `src/components/theme.ts`, `src/main.tsx` |
| Controller / store | `useReducer` hook, tick + autosave | `src/game/useGame.ts` |
| Game engine | Pure TypeScript functions, time passed in explicitly | `src/game/engine.ts` |
| Balancing config | One data file, values from `mvp.md` | `src/game/config.ts` |
| Persistence | Versioned JSON in `localStorage`, validated on load | `src/game/persistence.ts` |
| Build | Vite | `vite.config.ts` |
| Tests | Vitest (engine, persistence, formatting) | `src/game/*.test.ts` |
| Hosting | Cloudflare Workers static assets | `wrangler.jsonc`, `public/_headers` |
| CI | GitHub Actions: typecheck, test, build | `.github/workflows/ci.yml` |

Bundle: ~84 KB gzipped JS + ~9 KB CSS; browsers fetch only the Latin font subsets (~90 KB, cached for a year). After the first load the game makes no network requests.

## Local development

```bash
npm install
npm run dev          # http://localhost:5173 with hot reload
npm test             # unit tests
npm run build        # typecheck + production build into dist/
npm run cf:dev       # serve dist/ exactly as Cloudflare would (headers, SPA fallback)
```

## Option 1 (recommended): Cloudflare Workers Builds, Git-connected

No API token is stored in GitHub; Cloudflare pulls the repo and builds it.

1. Create a free Cloudflare account.
2. Dashboard → **Workers & Pages** → **Create** → **Import a repository** → connect GitHub and select `PAISE_2026`.
3. Build settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy` (default)
   - Production branch: `master`
   - Non-production branch builds: enable for PR previews if wanted
4. Save and deploy. The game is live at `https://software-engineer-simulator.<account>.workers.dev`.

Every push to `master` redeploys; branches/PRs get preview URLs. To stay well within the free 3,000 build-minutes/month, avoid building every branch.

## Option 2: Manual deploy from a laptop

```bash
npx wrangler login     # opens browser once
npm run deploy         # build + upload dist/
```

## Option 3 (fallback): GitHub Pages

Also free for public repos. Requires `base: '/PAISE_2026/'` in `vite.config.ts` (repo subpath) and a Pages workflow uploading `dist/`. `public/_headers` is ignored there.

## Things to know

- **Saves are per origin.** `localStorage` is tied to the exact domain. Moving from `*.workers.dev` to a custom domain later will make existing saves look "missing". Pick the final URL before sharing the game widely.
- **Security headers** (`public/_headers`): strict CSP (`script-src 'self'`), no framing, `nosniff`. Hashed assets under `/assets/` are cached for one year as immutable; `index.html` is revalidated, so deploys take effect immediately.
- **Custom domain** (optional): ~$10–11/year via Cloudflare Registrar, then Workers → Settings → Domains & Routes.
- **Several tabs**: each tab autosaves its own state, so the tab saved last wins. Acceptable for the MVP; a `storage` event listener could detect this later.
