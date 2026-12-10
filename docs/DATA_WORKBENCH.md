# GeoSource Data Workbench — v0.4.0

## What is executable now

The repository now contains a real Sentinel-2 Level-2A discovery and clipping path:

1. The browser draws or imports a GeoJSON `Polygon` / `MultiPolygon` in WGS84.
2. FastAPI validates the geometry and submits an STAC Item Search to Earth Search v1 (`sentinel-2-l2a`).
3. The API returns scene date, cloud percentage, platform, tile metadata, preview URL where present, and the available COG band assets.
4. The user chooses one scene, one or more bands, output resolution, and output CRS.
5. The API creates a background processing job. Rasterio/GDAL reads the COG assets using HTTP range reads, reprojects/resamples them to one output grid, masks pixels outside the AOI and writes a tiled, compressed multi-band GeoTIFF.
6. The Download Manager polls the job and exposes the final `.tif` when it is ready.

The current public-data adapter uses Earth Search / Element 84's Sentinel-2 COG collection. The AWS Open Data Registry describes this collection as Sentinel-2 L2A Cloud-Optimized GeoTIFFs and identifies Earth Search as its STAC API. Sentinel-2 data are free and openly accessible under the Sentinel data terms, but users must retain attribution and check the terms for their use case.

## API routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/health` | API and engine status |
| GET | `/api/v1/capabilities` | Provider/product capability matrix |
| POST | `/api/v1/discovery/search` | AOI + date + cloud cover search |
| GET | `/api/v1/items/{item_id}` | Retrieve a cached STAC scene |
| GET | `/api/v1/items/{item_id}/preview` | Direct thumbnail or generated RGB quicklook |
| POST | `/api/v1/processing/estimate` | Approximate area, pixel count and uncompressed output size |
| POST | `/api/v1/items/{item_id}/download` | Queue an AOI clip job |
| GET | `/api/v1/jobs` | Recent jobs in the active API process |
| GET | `/api/v1/jobs/{job_id}` | Job state and progress stage |
| POST | `/api/v1/jobs/{job_id}/cancel` | Request cancellation |
| GET | `/api/v1/jobs/{job_id}/download` | Download the generated GeoTIFF |

The browser never supplies an asset URL. It supplies a cached item ID and band keys; the server resolves the corresponding asset href from the STAC record and checks the expected HTTPS S3 host before opening it. Temporary signed URLs are not persisted.

## Supported Sentinel-2 output bands

The adapter maps STAC asset keys and EO band metadata to Sentinel-2 band labels where available: B01, B02, B03, B04, B05, B06, B07, B08, B8A, B09, B11, B12, SCL, AOT and WVP (up to 15 channels per export). Actual availability is per Item; the UI shows only assets that the Item provides as GeoTIFF/COG data.

All selected output bands share one target grid. Continuous reflectance bands use bilinear resampling; SCL uses nearest-neighbour. Original band scale/offset metadata are kept on the output bands; the stored pixel values are not silently converted to floating-point reflectance. The GeoTIFF tags preserve scene ID, acquisition date, cloud cover, selected bands, CRS, resolution, processing description and AOI geometry hash.

`AUTO_UTM` selects a UTM zone from the AOI centroid. Explicit projected CRSs are accepted. Geographic CRSs are rejected because the resolution selector is in metres.

## Known limitations (do not infer support)

- Sentinel-1 GRD and Landsat are shown as roadmap entries only. They are not active download adapters in this build.
- Copernicus Data Space is shown as a catalogue reference, not an active authenticated download connector. Its STAC catalogue exposes a limited subset of collections; OData and other download workflows may require OAuth2.
- One scene is clipped per job. Multi-scene mosaicking, compositing, cloud masking, indices, time series, vector downloads, DEM clipping and batch AOI queues are not implemented yet.
- Output is a tiled, Deflate-compressed GeoTIFF; it is not claimed to be a Cloud-Optimized GeoTIFF (COG).
- The API keeps STAC item/job state in process memory. Run one API worker. A restart clears the active job list; generated files remain in `data/derived/jobs` until the retention cleanup runs.
- Cancellation is cooperative between bands; an in-progress GDAL read is allowed to finish before the worker stops.
- There is a server-side pixel limit (`GEOSOURCE_MAX_OUTPUT_PIXELS`, default 50 million pixels per output grid) to avoid accidental huge in-memory reads. Large AOIs should use coarser resolution or be split.
- Public Earth Search is best-effort; it does not provide an uptime guarantee. A catalog search succeeding is not a live validation that every returned object remains readable.
- Live access to Earth Search / AWS COGs could not be exercised from the build container. Automated processing tests use a local synthetic GeoTIFF; provider endpoint and asset reads must be smoke-tested from the deployment environment.

## Local execution

Requirements: Node.js 18+, Python 3.10+ recommended, and network access from the backend to Earth Search and the public S3 COG assets.

```bash
python -m pip install -r requirements.txt
npm start
```

Then open `http://localhost:4173/workbench.html`. `server.mjs` starts Uvicorn automatically and proxies `/api/v1/*` to the Python API. To run the services separately, use:

```bash
npm run start:api
npm run start:web
```

The API is also available directly at `http://127.0.0.1:8000/docs` during local development.

## Production deployment

The frontend is still a static-first site. Raster processing must run on a Python host with GDAL/Rasterio and persistent storage; it cannot run in Cloudflare Pages Functions. Deploy the API using the included `Dockerfile` (one worker) and configure `GEOSOURCE_API_ORIGIN` in Cloudflare Pages so `functions/api/v1/[[path]].js` proxies `/api/v1/*` to the API origin.

Use HTTPS, set `GEOSOURCE_CORS_ORIGINS` to the exact public site origins, persist `/app/data/derived`, monitor storage use, and apply authentication/rate limits before exposing a shared production service to the public. Do not put provider credentials into browser JavaScript.

## Provider references

- Earth Search STAC API v1: https://earth-search.aws.element84.com/v1
- Element 84 Sentinel-2 L2A collection notes: https://github.com/Element84/earth-search/blob/main/docs/collections/sentinel-2-l2a.md
- AWS Registry of Open Data — Sentinel-2 L2A COGs: https://registry.opendata.aws/sentinel-2-l2a-cogs/
