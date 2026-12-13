# sandbox/ — offline verification harness

Used only when `npm install` is unavailable (e.g. an air-gapped build box). It lets us:

- type-check the whole app against minimal shims for `react`, `next/*` and `cloudflare:workers`;
- server-render every page with real React 19 against a SQLite-backed D1 double + demo seed;
- compile Tailwind and take Playwright screenshots at phone / tablet / desktop widths.

It is **not** part of the app and is excluded from the main `tsconfig.json`. On a normal machine use
`npm run typecheck`, `npm test` and `npm run build` instead.

```bash
tsx --tsconfig sandbox/tsconfig.json sandbox/render.tsx      # SSR every route → sandbox/out/*.html
node sandbox/screenshot.mjs                                  # PNGs → sandbox/out/shots
```
