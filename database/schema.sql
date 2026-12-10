-- GeoSource production target schema (PostgreSQL + PostGIS)
-- This schema is a design asset; the current MVP runs from data/catalog.json.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE providers (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  homepage_url    TEXT NOT NULL,
  country_code    CHAR(2),
  provider_type   TEXT NOT NULL DEFAULT 'publisher',
  support_url     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE data_sources (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                TEXT UNIQUE NOT NULL,
  provider_id         TEXT REFERENCES providers(id),
  title               TEXT NOT NULL,
  title_ar            TEXT,
  summary             TEXT,
  category            TEXT NOT NULL,
  themes              TEXT[] NOT NULL DEFAULT '{}',
  coverage_label      TEXT,
  coverage_geom       geometry(MultiPolygon, 4326),
  spatial_resolution  TEXT,
  nominal_gsd_m       NUMERIC,
  temporal_start      DATE,
  temporal_end        DATE,
  temporal_resolution TEXT,
  formats             TEXT[] NOT NULL DEFAULT '{}',
  access_mode         TEXT NOT NULL CHECK (access_mode IN ('download','portal','api','viewer','request')),
  registration        TEXT,
  status              TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('active','degraded','paused','retired','unknown')),
  status_reason       TEXT,
  best_for            TEXT,
  caveats             TEXT,
  metadata_json       JSONB NOT NULL DEFAULT '{}',
  last_verified_at    TIMESTAMPTZ,
  metadata_checked_at TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX data_sources_category_idx ON data_sources(category);
CREATE INDEX data_sources_themes_gin ON data_sources USING GIN(themes);
CREATE INDEX data_sources_coverage_gix ON data_sources USING GIST(coverage_geom);
CREATE INDEX data_sources_metadata_gin ON data_sources USING GIN(metadata_json);

CREATE TABLE source_endpoints (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id       UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
  endpoint_type   TEXT NOT NULL CHECK (endpoint_type IN ('landing_page','download','stac','wms','wmts','wfs','ogc_api','rest','documentation','license')),
  url             TEXT NOT NULL,
  protocol        TEXT,
  layer_or_collection TEXT,
  requires_auth   BOOLEAN NOT NULL DEFAULT false,
  credential_ref  TEXT,
  is_primary      BOOLEAN NOT NULL DEFAULT false,
  metadata_json   JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX source_endpoints_source_idx ON source_endpoints(source_id);

CREATE TABLE licenses (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id           UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
  license_name        TEXT NOT NULL,
  license_url         TEXT,
  commercial_reuse    TEXT NOT NULL DEFAULT 'unknown' CHECK (commercial_reuse IN ('allowed','not_allowed','permission_required','unknown')),
  redistribution      TEXT NOT NULL DEFAULT 'unknown' CHECK (redistribution IN ('allowed','restricted','permission_required','unknown')),
  attribution_text    TEXT,
  share_alike         BOOLEAN NOT NULL DEFAULT false,
  evidence_url        TEXT,
  checked_at          TIMESTAMPTZ,
  notes               TEXT
);
CREATE INDEX licenses_source_idx ON licenses(source_id);

CREATE TABLE dataset_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id           UUID NOT NULL REFERENCES data_sources(id),
  provider_item_id    TEXT NOT NULL,
  collection_id       TEXT,
  title               TEXT NOT NULL,
  geometry            geometry(Geometry, 4326),
  bbox                geometry(Polygon, 4326),
  acquired_at         TIMESTAMPTZ,
  processing_level    TEXT,
  platform            TEXT,
  gsd_m               NUMERIC,
  cloud_cover_pct     NUMERIC CHECK (cloud_cover_pct BETWEEN 0 AND 100),
  assets_json         JSONB NOT NULL DEFAULT '[]',
  raw_metadata        JSONB NOT NULL DEFAULT '{}',
  UNIQUE(source_id, provider_item_id)
);
CREATE INDEX dataset_items_geometry_gix ON dataset_items USING GIST(geometry);
CREATE INDEX dataset_items_acquired_idx ON dataset_items(acquired_at DESC);

CREATE TABLE provider_checks (
  id              BIGSERIAL PRIMARY KEY,
  provider_id     TEXT REFERENCES providers(id),
  source_id       UUID REFERENCES data_sources(id) ON DELETE CASCADE,
  endpoint_id     UUID REFERENCES source_endpoints(id) ON DELETE CASCADE,
  checked_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  http_status     INTEGER,
  latency_ms      INTEGER,
  health_state    TEXT NOT NULL CHECK (health_state IN ('ok','degraded','down','auth_required','rate_limited','unknown')),
  error_code      TEXT,
  details         JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX provider_checks_source_time_idx ON provider_checks(source_id, checked_at DESC);

CREATE TABLE user_favorites (
  user_id       UUID NOT NULL,
  source_id     UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, source_id)
);

CREATE TABLE user_aois (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL,
  name          TEXT NOT NULL,
  geom          geometry(MultiPolygon, 4326) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_aois_geom_gix ON user_aois USING GIST(geom);

CREATE TABLE discovery_jobs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID,
  aoi_id          UUID REFERENCES user_aois(id),
  query_json      JSONB NOT NULL,
  state           TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','succeeded','partial','failed','cancelled')),
  result_json     JSONB,
  error_json      JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at      TIMESTAMPTZ,
  finished_at     TIMESTAMPTZ
);
CREATE INDEX discovery_jobs_state_idx ON discovery_jobs(state, created_at);


-- GeoSource 0.2 additive local catalog metadata (optional columns for a future Postgres migration)
-- publisher TEXT, last_verified DATE, country_specific BOOLEAN, featured_egypt BOOLEAN,
-- data_kind TEXT, source_record_url TEXT, terms_url TEXT
