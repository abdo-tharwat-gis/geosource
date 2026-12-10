# Changelog

## 0.4.0 — 2026-12-10 — Satellite Data Workbench
- Added a separate Arabic-first Satellite Data Workbench with Leaflet AOI drawing, GeoJSON import, date/cloud filters, scene cards, band selection, CRS/resolution controls and download manager.
- Added a FastAPI STAC adapter for Earth Search Sentinel-2 L2A discovery.
- Added COG-backed Rasterio/GDAL processing: AOI masking, reprojection, resampling and multi-band compressed GeoTIFF output.
- Added background job tracking, stage progress, cooperative cancellation and generated-file downloads.
- Added Node-to-FastAPI local proxy and optional backend process startup from `npm start`.
- Added Cloudflare Pages API proxy function, Docker deployment and workbench deployment documentation.
- Sentinel-1, Landsat, multi-scene mosaics, cloud masking, DEM and vector processing remain explicitly unsupported by the active processing engine.

## 0.2.0 — 2026-12-10
- Expanded the Egypt source catalogue to 98 records and added research/attribution notes.
- Added the Egypt CPC rainfall station index and local-source highlights.

## 0.1.0
- Original worldwide catalogue of 63 sources across 13 categories.
