# GeoSource — GIS Data Gateway (static build)

Live site: https://abdo-tharwat-gis.github.io/geosource/

Arabic-first (RTL) directory of 98 GIS and remote-sensing data sources in 16 categories, plus a 55-station index of Egyptian CPC rainfall stations.

## What this build is

The original package shipped a Node server (`server.mjs`) with three `/api` routes. GitHub Pages serves static files only, so this copy is the same UI with the API layer removed:

- `app.js` reads `catalog.json` directly instead of calling `/api/sources`.
- `egypt-stations.html` reads `egypt_cpc_stations.json` instead of calling `/api/egypt/stations`.
- Asset, page and data references are relative so the site works from a `/geosource/` subpath.
- Internal product docs (`docs/*.md`) are not published with the site.

Everything else (search, category strip, region and access filters, sorting, favorites in localStorage, dark/light theme, source detail dialog, CSV export) runs in the browser unchanged.

## Files

- `index.html`, `styles.css`, `app.js` — the catalog UI
- `catalog.json` — 98 sources
- `egypt-stations.html`, `egypt_cpc_stations.json` — 55 Egyptian rainfall stations
