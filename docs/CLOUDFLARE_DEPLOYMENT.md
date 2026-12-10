# Cloudflare Pages Deployment

GeoSource ships as a static site plus an optional Pages Function API. No build step, no
framework, no npm dependencies.

## What runs where

| Layer | Local (`npm start`) | Cloudflare Pages | GitHub Pages |
| --- | --- | --- | --- |
| `index.html`, `egypt-stations.html`, `assets/` | `server.mjs` static handler | static assets | static assets |
| `GET /api/sources` | `server.mjs` | `functions/api/sources.js` | not available |
| `GET /api/egypt/stations` | `server.mjs` | `functions/api/egypt/stations.js` | not available |
| `GET /data/catalog.json` | `server.mjs` | static asset | static asset |
| `GET /data/egypt_cpc_stations.json` | `server.mjs` | static asset | static asset |

The frontend requests the API first and falls back to the JSON files, so the same build
works on a host with Functions, a plain static host, and from any subpath.

## Project settings

- Build command: none (leave empty)
- Build output directory: `/` (repository root)
- Framework preset: None
- Functions directory: `functions` (default, auto-detected)

## Deploy from Git

1. Push the repository to GitHub.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Pick the repository, keep the build command empty, output directory `/`.
4. Deploy. Every push to `main` redeploys; pull requests get preview URLs.

## Deploy by direct upload

```bash
npx wrangler pages deploy . --project-name geosource
```

The uploaded directory keeps `functions/`, so the API routes work on direct uploads too.

## Notes

- `server.mjs` is a local dev/test server only. It is not used on Cloudflare Pages: a
  traditional long-running Node server does not run there. The `/api` routes are served by
  Pages Functions instead, with the same response shape.
- If the API is not needed, delete `functions/` and the site still works from
  `data/catalog.json`.
- Custom domains, preview deployments and caching are configured in the Cloudflare
  dashboard; nothing in this repository assumes a specific hostname or root path.
