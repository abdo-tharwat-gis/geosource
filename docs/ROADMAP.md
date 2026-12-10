# GeoSource Roadmap

The roadmap is ordered by product value and technical dependency. Dates are not promises; each phase has exit criteria.

## Phase 0 — Catalogue credibility

- [x] Arabic responsive data directory.
- [x] Original 63-source baseline (0.1.0); expanded to 98 source records across 16 themes in 0.2.0.
- [x] Access-mode, region, favorites and search filters.
- [x] Source details and Egypt quick-entry block.
- [ ] Add `last_verified_at`, `license_url`, `commercial_reuse`, `redistribution` and `evidence_url` as first-class fields for every entry.
- [ ] Run scheduled link checks and maintain a reviewed changelog.

**Exit:** 95% of entries have live publisher URL, version, license evidence and last checked date.

## Phase 1 — Product discovery and comparison

- [ ] Source/provider registry separated from individual datasets.
- [ ] Dataset cards include collection ID, product version, period, spatial extent and processing level.
- [ ] Compare 2–4 data candidates in a technical matrix.
- [ ] Export APA/DOI/provider citation and full attribution text.
- [ ] Admin screen for adding/editing a source without editing JSON manually.

**Exit:** user can choose an appropriate product and produce a reproducible source record without guessing.

## Phase 2 — AOI-aware search

- [ ] AOI map draw, upload GeoJSON and paste WKT.
- [ ] Spatial intersection search for source coverage.
- [ ] Date, resolution, cloud and format filters.
- [ ] STAC adapter: Copernicus Data Space and other public STAC endpoints.
- [ ] Return cursor pagination and provider-specific warnings.

**Exit:** user defines a study area and receives products that actually intersect the area/time requested.

## Phase 3 — OGC and API connectors

- [ ] WMS/WMTS layer registry for preview.
- [ ] WFS / OGC API Features for vector access.
- [ ] Open-Meteo / NASA POWER / WaPOR / USGS event APIs where license and quota permit.
- [ ] Credential vault and server-side provider token management.
- [ ] Quota-aware caching and retry handling.

**Exit:** selected open services return normalized data through GeoSource without exposing credentials.

## Phase 4 — Spatial workbench

- [ ] Interactive map using MapLibre GL JS.
- [ ] Layer stack and source comparison swipe for supported imagery.
- [ ] AOI metadata summary.
- [ ] Basic vector inspect and attribute table.
- [ ] Metadata-first preview for rasters; no promise of full browser-side raster analytics yet.

**Exit:** user can inspect candidate layers on a map while retaining source attribution.

## Phase 5 — Processing and exports

- [ ] Async jobs using GDAL/Rasterio/GeoPandas/xarray.
- [ ] Clip, reproject, mosaic and band subset only for products whose terms permit it.
- [ ] COG/GeoPackage export.
- [ ] Derived product lineage: input IDs, versions, processing parameters and timestamps.
- [ ] Job quota and cancellation controls.

**Exit:** users can create reproducible derivative datasets, not just navigate to sources.

## Phase 6 — Projects and collaboration

- [ ] Accounts, project workspaces and favorite sync.
- [ ] Share a source shortlist/AOI.
- [ ] Citation report and project source manifest.
- [ ] Saved AOI alerts for new scenes or source status changes.
- [ ] Team roles and project audit trail.

**Exit:** GeoSource becomes a repeatable research workspace.

## Release gates

- No dataset is advertised as open for commercial reuse without a product-specific license review.
- No tile scraping or unauthorized mirroring.
- Provider outages never appear as "no data" without an explicit provider-error state.
- Every result includes a source, timestamp or product version, and attribution.


## تحديث 10 ديسمبر 2026 — توسعة المصادر المصرية

- تمت إضافة 26 سجلًا مصريًا/إقليميًا جديدًا إلى الكتالوج الحالي دون إعادة بنائه من الصفر.
- تمت إضافة فهرس محطات CPC المصرية في `data/egypt_cpc_stations.json`.
- تم توسيع قسم Egypt Data Center ليقرأ المصادر المميزة تلقائيًا من الكتالوج.
- ما زال التكامل الحي وتنزيل بيانات الطقس/المرئيات ومعالجة Raster خارج نطاق MVP الحالي.
