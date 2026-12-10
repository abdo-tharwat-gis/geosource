# GeoSource API Design

This is the target API contract. The running MVP implements `/api/health`, `/api/sources`, and `/api/egypt/stations`.

## 1. Current endpoints

### `GET /api/health`

```json
{ "status": "ok", "service": "GeoSource API", "version": "0.2.0" }
```

### `GET /api/sources`

Query parameters:
- `q`: text search.
- `category`: exact category.
- `region`: substring match, e.g. `مصر` or `عالمي`.
- `access`: `download | portal | api | viewer | request`.

Response:

```json
{
  "total": 1,
  "items": [
    {
      "id": "S01",
      "name": "Copernicus Data Space Ecosystem",
      "category": "مرئيات فضائية",
      "region": "عالمي",
      "access": "portal",
      "url": "https://dataspace.copernicus.eu/browser/"
    }
  ]
}
```

The actual catalog item contains additional descriptive fields; the example is abbreviated.

## 2. Target endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/catalog/sources` | Paginated source catalogue with facets |
| GET | `/api/v1/catalog/sources/{sourceId}` | Source details and endpoints |
| GET | `/api/v1/catalog/categories` | Category metadata and counts |
| GET | `/api/v1/catalog/providers` | Provider registry |
| POST | `/api/v1/discovery/search` | Search available products across providers |
| POST | `/api/v1/discovery/coverage` | Find sources covering an AOI |
| GET | `/api/v1/items/{provider}/{itemId}` | Normalized product metadata |
| GET | `/api/v1/items/{provider}/{itemId}/assets` | Resolve asset links and formats |
| POST | `/api/v1/compare` | Compare candidate products |
| POST | `/api/v1/citations/export` | Export citations and attribution text |
| POST | `/api/v1/favorites` | Save user favorites (authenticated) |
| GET | `/api/v1/status/providers` | Adapter health and known degradation |

## 3. Search request (target)

```json
{
  "aoi": {
    "type": "Polygon",
    "coordinates": [[[29.7, 30.0], [30.1, 30.0], [30.1, 30.3], [29.7, 30.3], [29.7, 30.0]]]
  },
  "timeRange": { "start": "2024-01-01", "end": "2024-12-31" },
  "themes": ["optical-imagery", "land-cover"],
  "filters": {
    "maxCloudCover": 20,
    "maxGsdMeters": 30,
    "processingLevels": ["L2A", "Level-2"],
    "accessModes": ["download", "api"],
    "commercialReuse": false
  },
  "pageSize": 50,
  "cursor": null
}
```

## 4. Normalized dataset item

```json
{
  "id": "provider:item-id",
  "providerId": "copernicus-data-space",
  "collectionId": "sentinel-2-l2a",
  "title": "Sentinel-2 L2A acquisition",
  "description": "Provider-authored product description",
  "geometry": { "type": "Polygon", "coordinates": [] },
  "bbox": [29.7, 30.0, 30.1, 30.3],
  "datetime": "2024-08-12T08:31:21Z",
  "gsdMeters": 10,
  "cloudCoverPercent": 7.8,
  "platform": "Sentinel-2A",
  "processingLevel": "L2A",
  "assets": [
    { "key": "visual", "href": "https://provider.example/asset", "type": "image/tiff; application=geotiff; profile=cloud-optimized", "roles": ["data"] }
  ],
  "license": { "code": "provider-defined", "url": "https://provider.example/license", "commercialReuse": "unknown", "redistribution": "unknown" },
  "attribution": "Contains modified Copernicus Sentinel data",
  "metadata": { "rawProviderResponse": {} }
}
```

## 5. Error model

Use consistent errors with a request ID:

```json
{
  "error": {
    "code": "PROVIDER_RATE_LIMIT",
    "message": "The provider temporarily limited this request.",
    "provider": "provider-id",
    "retryable": true,
    "retryAfterSeconds": 30,
    "requestId": "opaque-id"
  }
}
```

Do not convert provider failures to empty results. Distinguish `no coverage`, `no matching dates`, `provider unavailable`, `authentication required`, and `rate limited`.

## 6. Search ranking response explanation

Each result should return `matchReasons`, `warnings`, and `scoreBreakdown`, e.g.:

- AOI intersects product footprint.
- Date range overlaps.
- Resolution is within requested limit.
- Cloud cover meets threshold.
- License allows the requested intended use, or requires review.

A ranking score must not replace the license warnings.


## Current MVP additive endpoint — Egyptian CPC station directory

- `GET /api/egypt/stations` returns the station list, total, source URL and retrieval date from `data/egypt_cpc_stations.json`.
- The endpoint exposes a reviewed station index only; it does not proxy or download the underlying daily rainfall time series. Use each provider's live station interface to obtain observations.
