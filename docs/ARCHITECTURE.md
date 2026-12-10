# GeoSource — Technical Architecture

**Target:** scalable data-discovery platform for GIS / Earth Observation.

## 1. Architecture overview

```text
[Browser / Mobile]
       |
       v
[Web Frontend: Arabic RTL]
       |
       v
[API Gateway / Backend]
       |------------------ Catalog + Search -------------------|
       |                                                        |
       v                                                        v
[PostgreSQL + PostGIS]                                  [Search Index]
       |
       +-------------------- Provider Adapters ----------------+
                              |      |      |      |
                              v      v      v      v
                            STAC   OGC     REST   Download
                           APIs   Services APIs   Portals
                              |
                              v
                    [Metadata / Availability]
                              |
                     [Cache + Job Queue]
                              |
                [Optional AOI processing workers]
                              |
                    [Object storage / cache]
```

### MVP in this repository

- `index.html` + `assets/app.js` + `assets/styles.css`: static client.
- `data/catalog.json`: normalized editorial catalog.
- `server.mjs`: built-in Node HTTP server and simple catalog API.
- Favorites/theme are browser-local only.

### Target production stack

| Layer | Recommended technology | Reason |
|---|---|---|
| Frontend | React + TypeScript + Vite (or Next.js if SEO/content routing dominates) | Component system and typed filters |
| Map viewer | MapLibre GL JS | Open-source vector map client; flexible basemap providers |
| API | Python FastAPI | Strong geospatial ecosystem and async APIs |
| Metadata DB | PostgreSQL + PostGIS | Geometry footprints, AOI intersections and spatial queries |
| Search | PostgreSQL full-text first; OpenSearch when catalog grows | Arabic/English search and facets |
| Cache | Redis | Provider response/cache and rate limiting |
| Jobs | Celery/RQ + Redis or managed queue | Asynchronous AOI discovery and long-running tasks |
| Geospatial processing | GDAL, Rasterio, GeoPandas, PyProj, xarray, rio-cogeo | Raster/vector standards and scientific formats |
| Object storage | S3-compatible object storage | Only derived/user-authorized files; do not mirror upstream datasets by default |
| Observability | OpenTelemetry + structured logs + uptime checks | Source API and adapter reliability |

The current plain HTML prototype is deliberately low-dependency. The production stack is an architectural target, not already wired into this version.

## 2. Data acquisition patterns

### A. STAC catalog adapter

Use STAC wherever available. Normalize:
- `collection.id`, title and provider.
- `item.id`, datetime/start/end.
- `geometry` and `bbox`.
- `assets` with `href`, media type, roles, checksum and size if present.
- `eo:cloud_cover`, `gsd`, `platform`, `instruments`, `proj:*`, processing level.
- provider/license/attribution from collection and item metadata.

Do not assume one STAC schema extension exists on all catalogs. Preserve unknown source metadata in a JSONB field.

### B. OGC services

Support WMS/WMTS for visualization and WFS/OGC API Features for features. Treat WMS/WMTS as display services unless a separate data-download endpoint is explicitly provided. Store service version, layer id, CRS support, style, GetCapabilities URL and provider attribution.

### C. REST / scientific APIs

Create adapters with provider-specific pagination, spatial filters, units, time conventions, rate limits, key requirements and error mapping. Normalize outputs but preserve original units/metadata.

### D. Direct downloads

Store a stable landing page and the actual asset URL where available. For signed/temporary URLs, resolve them at request time; never write ephemeral tokens into catalog JSON or logs.

### E. Request-only sources

Where providers require a request or institutional agreement, present the proper request channel. Do not automate access or mark as downloadable.

## 3. AOI search model

A user may submit a GeoJSON Polygon/MultiPolygon or draw one on the map.

1. Validate geometry, coordinates and ring closure.
2. Convert to EPSG:4326 for provider query where required.
3. Store original geometry and calculate area/centroid in a projected CRS appropriate to the region.
4. Query STAC `intersects` / `bbox` and provider-specific area filters.
5. Intersect with known source coverage footprints in PostGIS.
6. Filter by date interval, processing level, cloud threshold, resolution and license.
7. Return a ranked list, explaining why each result matched.
8. Provide asset links and citation metadata.

Ranking must be transparent: coverage fit, temporal fit, nominal GSD, completeness/quality, processing level, freshness, access friction and reuse license. Do not bury an unfavorable license to improve a score.

## 4. Source adapter interface

Each provider adapter should implement:

```text
ProviderAdapter
  id
  capabilities()
  search(query, aoi, timeRange, filters, cursor)
  getItem(itemId)
  getCollection(collectionId)
  resolveAsset(assetId)
  healthCheck()
  attribution(itemOrCollection)
  rateLimitPolicy()
```

Each provider-specific result must map into the normalized `DatasetItem` object described in `API_DESIGN.md` while retaining the raw response.

## 5. Security and credentials

- Never put provider credentials in browser code or public catalog JSON.
- Store secrets in environment variables / managed secret storage.
- Use a server-side token broker for providers that require credentials.
- Apply per-user and per-provider rate limits.
- Validate URL schemes and host allowlists before server-side fetches to prevent SSRF.
- Restrict server-side fetch size, timeouts, redirects and content types.
- Avoid storing personal data from provider accounts unless a feature needs it.
- For external downloads, prefer user browser navigation to the official source if proxying is not required.

## 6. Data lifecycle and freshness

Each source record should have:
- `last_verified_at` — link and access check timestamp.
- `metadata_checked_at` — technical facts and licence checked timestamp.
- `status` — active, degraded, paused, retired, unknown.
- `status_reason` and `evidence_url`.
- `next_review_at` — determined by source volatility.

Recommended review intervals:
- Dynamic APIs and weather: 7–30 days.
- Satellite catalogs and major portals: 30–90 days.
- Static global datasets: 90–180 days, plus release announcements.
- Terms and license pages: every 90 days or before adding a commercial integration.

## 7. Observability

Measure provider uptime and response latency separately from data freshness. A healthy API can still serve an old dataset. Store health checks with timestamp, HTTP status, latency, error type and adapter version; never infer data currency solely from API uptime.

## 8. Deployment

### MVP
- Node 18+: `npm start`.
- One process serves files and catalog endpoints.
- No external DB or build required.

### Production
- Frontend deployed as static assets/CDN.
- FastAPI behind reverse proxy/API gateway.
- PostgreSQL/PostGIS managed database.
- Redis/queue for async jobs.
- Separate workers for AOI checks and source link monitoring.
- Health endpoints, structured logs and automated backups.

## 9. Scaling stages

1. Static catalogue + manual curation.
2. Admin workflow + automated source checks.
3. STAC and OGC adapters.
4. AOI discovery and comparison.
5. Spatial metadata search with PostGIS.
6. User workspaces and reproducibility exports.
7. Optional processing orchestration for data that can legally be processed remotely.
