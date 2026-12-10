# Deployment Notes

## Local run

```bash
node --version   # Node 18+
npm start
```

Open `http://localhost:4173`.

## Deploy as a Node service

The included `server.mjs` uses Node core modules only and reads the local `data/catalog.json` file. Set the service start command to:

```bash
npm start
```

Set `PORT` from the hosting provider. Keep the service root at the directory containing `package.json` and `server.mjs`.

Recommended hosting shape for the MVP: one small Node web service. No database is needed until user accounts, admin editing, or live product search are added.

## Static-only deployment

The client attempts `api/sources` first and falls back to `data/catalog.json`; the stations
page does the same with `api/egypt/stations` and `data/egypt_cpc_stations.json`. All asset,
page, data and document references are relative, so the site runs at a domain root or under
a subpath such as `/geosource/` with no changes.

- GitHub Pages: publish the repository root of `main`. The site is served at
  `https://<user>.github.io/<repo>/` and the API falls back to the JSON files.
- Cloudflare Pages: static assets plus the Pages Functions in `functions/` provide the same
  `/api` routes as `server.mjs`. See `CLOUDFLARE_DEPLOYMENT.md`.

## Production architecture

For the full product, separate the static frontend, API, database, worker and object storage. See `ARCHITECTURE.md` and `ROADMAP.md`.

## Environment variables

Current MVP:
- `PORT` — optional, defaults to `4173`.

Future backend:
- `DATABASE_URL`
- `REDIS_URL`
- `OBJECT_STORAGE_ENDPOINT`
- `OBJECT_STORAGE_BUCKET`
- `OBJECT_STORAGE_ACCESS_KEY`
- `OBJECT_STORAGE_SECRET_KEY`
- provider API credentials, stored server-side only

Never commit `.env` files or publish API secrets in the frontend.
