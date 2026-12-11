// Cloudflare Pages Functions for the GeoSource v1 API.
//
// Two modes:
//  1. If GEOSOURCE_API_ORIGIN is set, every /api/v1/* request is proxied to the
//     Python FastAPI service (backend/) running anywhere that can host it.
//  2. Otherwise the routes below answer what Cloudflare Pages can genuinely do
//     on its own: STAC discovery against the public Earth Search index, item
//     metadata, the provider's own quicklook preview, and the AOI size estimate.
//     Raster clipping/downloads (rasterio + GDAL) are NOT available here and
//     return 501 with an explicit message instead of pretending to work.

const EARTH_SEARCH_URL = 'https://earth-search.aws.element84.com/v1';
const COLLECTION = 'sentinel-2-l2a';
const MAX_SEARCH_LIMIT = 60;
const MAX_OUTPUT_PIXELS = 50000000;
const MAX_AOI_VERTICES = 12000;
const UPSTREAM_TIMEOUT_MS = 30000;

const ALLOWED_ASSET_HOSTS = new Set([
  'sentinel-cogs.s3.us-west-2.amazonaws.com',
  'sentinel-cogs.s3.amazonaws.com',
  'earth-search.aws.element84.com',
  's3.us-west-2.amazonaws.com',
]);
const ALLOWED_ASSET_SUFFIXES = ['.amazonaws.com', '.element84.com', '.sentinel-cogs.s3.us-west-2.amazonaws.com'];

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });

const detail = (message, status) => json({ detail: message }, status);

const BAND_LABELS = {
  coastal: ['B01 · ساحلي', 60], blue: ['B02 · أزرق', 10], green: ['B03 · أخضر', 10],
  red: ['B04 · أحمر', 10], rededge1: ['B05 · Red Edge 1', 20], rededge2: ['B06 · Red Edge 2', 20],
  rededge3: ['B07 · Red Edge 3', 20], nir: ['B08 · NIR', 10], nir08: ['B8A · Narrow NIR', 20],
  nir09: ['B09 · Water Vapour', 60], swir16: ['B11 · SWIR 1', 20], swir22: ['B12 · SWIR 2', 20],
  scl: ['SCL · تصنيف السطح', 20], aot: ['AOT · Aerosol Optical Thickness', 10], wvp: ['WVP · Water Vapour', 10],
};
const BAND_CODE = { '01': 'coastal', '02': 'blue', '03': 'green', '04': 'red', '05': 'rededge1', '06': 'rededge2', '07': 'rededge3', '08': 'nir', '8a': 'nir08', '09': 'nir09', '11': 'swir16', '12': 'swir22' };

function assetBand(key, asset) {
  const k = String(key).toLowerCase();
  const title = String(asset.title || '').toLowerCase();
  if (BAND_LABELS[k]) return BAND_LABELS[k];
  const eoBands = asset['eo:bands'] || asset['raster:bands'] || [];
  for (const b of eoBands) {
    const name = String((b && b.common_name) || '').toLowerCase();
    if (BAND_LABELS[name]) return BAND_LABELS[name];
  }
  for (const probe of [k, title]) {
    for (const [alias, meta] of Object.entries(BAND_LABELS)) if (probe.includes(alias)) return meta;
    const m = probe.match(/\bb(0[1-9]|1[12]|8a)\b/i);
    if (m) { const alias = BAND_CODE[m[1].toLowerCase()]; if (alias) return BAND_LABELS[alias]; }
  }
  return null;
}

function allowedHref(href) {
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_ASSET_HOSTS.has(host) || ALLOWED_ASSET_SUFFIXES.some((s) => host.endsWith(s));
  } catch { return false; }
}

function normalizeItem(item) {
  const props = item.properties || {};
  const assets = item.assets || {};
  const bands = [];
  let thumbnail = null;
  for (const [key, asset] of Object.entries(assets)) {
    if (!asset || typeof asset !== 'object') continue;
    const href = asset.href;
    const media = String(asset.type || '').toLowerCase();
    const title = String(asset.title || key);
    const isImage = media.includes('image/png') || media.includes('image/jpeg') ||
      (typeof href === 'string' && /\.(png|jpe?g)$/i.test(href.split('?')[0]));
    if (['thumbnail', 'rendered_preview', 'visual', 'overview'].includes(key.toLowerCase()) && href && String(href).startsWith('https://') && isImage && !thumbnail) thumbnail = href;
    const isTiff = media.includes('tiff') || (typeof href === 'string' && /\.tiff?$/i.test(href.split('?')[0]));
    if (!href || !isTiff || !allowedHref(String(href))) continue;
    const meta = assetBand(key, asset);
    if (!meta) continue;
    const firstBand = (asset['eo:bands'] || asset['raster:bands'] || [{}])[0];
    const res = Number(asset.gsd || meta[1]);
    bands.push({
      key, label: meta[0], resolution_m: Number.isFinite(res) ? Math.round(res) : meta[1], title,
      media_type: asset.type || null, roles: asset.roles || [], href_available: true, href: String(href),
      common_name: firstBand && firstBand.common_name ? firstBand.common_name : null,
    });
  }
  bands.sort((a, b) => a.resolution_m - b.resolution_m || a.key.localeCompare(b.key));
  const dt = props.datetime || props.start_datetime || null;
  return {
    id: item.id, collection: item.collection || COLLECTION, datetime: dt,
    date: typeof dt === 'string' ? dt.slice(0, 10) : null,
    cloud_cover: props['eo:cloud_cover'] ?? null,
    platform: props.platform || props.constellation || 'Sentinel-2',
    instrument: props.instruments || null,
    mgrs_tile: props['s2:mgrs_tile'] || props['mgrs:utm_zone'] || null,
    gsd: props.gsd ?? null, epsg: props['proj:epsg'] ?? null,
    bbox: item.bbox || null, geometry: item.geometry || null,
    thumbnail, bands,
    license: props.license || 'Sentinel data — Copernicus open data terms',
    provider: 'Earth Search / Element 84 · AWS Open Data',
    source_url: `${EARTH_SEARCH_URL}/collections/${item.collection || COLLECTION}/items/${item.id}`,
  };
}

async function stacSearch(body) {
  const res = await fetch(`${EARTH_SEARCH_URL}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/geo+json, application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Earth Search HTTP ${res.status}`);
  return res.json();
}

async function stacItem(id) {
  const res = await fetch(`${EARTH_SEARCH_URL}/collections/${COLLECTION}/items/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/geo+json, application/json' },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  return res.json();
}

function validateAoi(geometry) {
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) {
    throw new Error('ارسم مضلعًا أو ارفع GeoJSON من نوع Polygon أو MultiPolygon.');
  }
  const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
  if (!Array.isArray(rings) || !rings.length) throw new Error('هندسة منطقة الدراسة غير صالحة.');
  let vertices = 0;
  const coords = [];
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 4) throw new Error('حدود منطقة الدراسة غير صالحة هندسيًا.');
    vertices += ring.length;
    for (const point of ring) {
      const lon = Number(point[0]); const lat = Number(point[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error('هندسة منطقة الدراسة غير صالحة.');
      if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new Error('إحداثيات المنطقة لازم تكون WGS84 / EPSG:4326.');
      coords.push([lon, lat]);
    }
  }
  if (vertices > MAX_AOI_VERTICES) throw new Error(`عدد نقاط المضلع كبير جدًا (الحد ${MAX_AOI_VERTICES}). بسّط الحدود قبل التحميل.`);
  if (!coords.length) throw new Error('مساحة منطقة الدراسة صفر.');
  return coords;
}

// UTM forward projection (WGS84), enough to size an AOI the same way the
// Python service does with pyproj.
function utmForward(lon, lat, zone) {
  const a = 6378137.0; const f = 1 / 298.257223563; const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const phi = lat * Math.PI / 180; const lam = lon * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const y = k0 * (M + N * Math.tan(phi) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
    + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));
  return [x, y];
}

function estimateOutput(geometry, resolution) {
  const coords = validateAoi(geometry);
  if (![10, 20, 60].includes(resolution)) throw new Error('الدقة المتاحة 10 أو 20 أو 60 متر.');
  const lon = coords.reduce((s, p) => s + p[0], 0) / coords.length;
  const lat = coords.reduce((s, p) => s + p[1], 0) / coords.length;
  const zone = Math.max(1, Math.min(60, Math.floor((lon + 180) / 6) + 1));
  const hemisphere = lat >= 0 ? 'EPSG:326' : 'EPSG:327';
  const projected = coords.map(([x, y]) => utmForward(x, y, zone));
  const xs = projected.map((p) => p[0]); const ys = projected.map((p) => p[1]);
  const minx = Math.min(...xs); const maxx = Math.max(...xs);
  const miny = Math.min(...ys); const maxy = Math.max(...ys);
  const width = Math.max(1, Math.ceil((maxx - minx) / resolution));
  const height = Math.max(1, Math.ceil((maxy - miny) / resolution));
  return {
    auto_crs: `${hemisphere}${String(zone).padStart(2, '0')}`,
    aoi_area_km2: Math.round(((maxx - minx) * (maxy - miny)) / 10000) / 100,
    estimated_pixels: width * height,
    estimated_uncompressed_mb_per_band: Math.round((width * height * 2 / (1024 * 1024)) * 100) / 100,
    within_processing_limit: width * height <= MAX_OUTPUT_PIXELS,
    processing_pixel_limit: MAX_OUTPUT_PIXELS,
    estimator: 'cloudflare-pages',
  };
}

async function readJson(request) {
  try { return await request.json(); } catch { throw new Error('تعذر قراءة بيانات الطلب.'); }
}

const PAGES_HEALTH = () => ({
  status: 'ok',
  service: 'GeoSource Processing API',
  version: '0.4.0',
  runtime: 'cloudflare-pages-functions',
  engines: {
    stac_discovery: true,
    provider_preview: true,
    aoi_estimate: true,
    client_side_clip: true,
    sentinel2_cog_clip: true,
    gdal_rasterio: false,
  },
  supported_products: ['sentinel-2-l2a'],
  note: 'Discovery, item metadata, provider quicklooks, AOI sizing and the AOI clip to GeoTIFF all run without a backend: the clip is written in the browser from the public COGs. The Python service is only needed for server-side batch processing.',
});

const PAGES_CAPABILITIES = () => ({
  providers: [
    {
      id: 'earth-search', name: 'Earth Search / AWS Open Data', collections: ['sentinel-2-l2a'],
      status: 'enabled', search: true, download_clip: true, client_side_clip: true,
      authentication: 'not required for the public Sentinel-2 COG collection',
      note: 'Search, item metadata and quicklooks are served by Cloudflare Pages Functions; the AOI clip and GeoTIFF write run in the browser from the public COGs.',
    },
    {
      id: 'copernicus-data-space', name: 'Copernicus Data Space Ecosystem',
      collections: ['sentinel-1-grd', 'sentinel-2-l2a', 'landsat-8-9-l1'],
      status: 'catalogue-reference-only', search: false, download_clip: false,
      authentication: 'OAuth2 required for many product downloads',
      note: 'Connector intentionally not marked active until authenticated download/asset processing is implemented and tested.',
    },
  ],
  output_formats: ['GeoTIFF'],
  operations: ['AOI mask', 'reprojection', 'resampling', 'multi-band stack'],
  resolutions_m: [10, 20, 60],
  runtime: 'cloudflare-pages-functions',
  client_side_clip: true,
  sentinel2_cog_clip: true,
  aoi_estimate: true,
  gdal_rasterio: false,
  engines: { stac_discovery: true, provider_preview: true, aoi_estimate: true, client_side_clip: true, sentinel2_cog_clip: true, gdal_rasterio: false },
  server_side: ['discovery/search', 'items/{id}', 'items/{id}/preview', 'processing/estimate', 'health', 'capabilities'],
  client_side: ['clip', 'geotiff-write'],
  requires_python_backend: [],
});

async function handlePages(request, url) {
  const seg = url.pathname.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean);
  const method = request.method.toUpperCase();

  if (seg.length === 0) return detail('مسار غير معروف.', 404);
  if (seg[0] === 'health' && method === 'GET') return json(PAGES_HEALTH());
  if (seg[0] === 'capabilities' && method === 'GET') return json(PAGES_CAPABILITIES());

  if (seg[0] === 'discovery' && seg[1] === 'search' && method === 'POST') {
    const body = await readJson(request);
    const start = String(body.start_date || '');
    const end = String(body.end_date || '');
    if (!start || !end) return detail('تاريخ البداية والنهاية مطلوبان.', 422);
    if (end < start) return detail('تاريخ النهاية لازم يكون بعد تاريخ البداية.', 422);
    try { validateAoi(body.geometry); } catch (err) { return detail(err.message, 422); }
    const limit = Math.max(1, Math.min(Number(body.limit) || 24, MAX_SEARCH_LIMIT));
    const cloudMax = Number(body.cloud_cover_max ?? 100);
    const collected = [];
    let nextLink = null;
    let page = { method: 'POST', url: `${EARTH_SEARCH_URL}/search`, body: {
      collections: [COLLECTION], intersects: body.geometry,
      datetime: `${start}T00:00:00Z/${end}T23:59:59Z`, limit: 100,
      sortby: [{ field: 'properties.eo:cloud_cover', direction: 'asc' }, { field: 'properties.datetime', direction: 'desc' }],
    } };
    try {
      for (let i = 0; i < 4; i += 1) {
        const res = await fetch(page.url, {
          method: page.method,
          headers: { 'Content-Type': 'application/json', Accept: 'application/geo+json, application/json' },
          body: page.method === 'POST' ? JSON.stringify(page.body) : undefined,
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
        if (!res.ok) return detail(`فهرس Earth Search رجع HTTP ${res.status}. حاول تقليل الفترة الزمنية أو إعادة المحاولة.`, 502);
        const payload = await res.json();
        for (const feature of payload.features || []) {
          const cloud = feature.properties && feature.properties['eo:cloud_cover'];
          if (cloud === null || cloud === undefined || Number(cloud) <= cloudMax) collected.push(normalizeItem(feature));
          if (collected.length >= limit) break;
        }
        if (collected.length >= limit) break;
        const next = (payload.links || []).find((l) => l.rel === 'next');
        if (!next || !next.href) break;
        nextLink = next.href;
        page = { method: String(next.method || 'GET').toUpperCase(), url: next.href, body: next.body || null };
      }
    } catch {
      return detail('تعذر الاتصال بفهرس Earth Search الآن. حاول مرة أخرى لاحقًا.', 502);
    }
    return json({
      provider: 'earth-search', collection: COLLECTION, count: Math.min(collected.length, limit),
      items: collected.slice(0, limit), has_more: Boolean(nextLink),
      note: 'Cloud cover is filtered after STAC retrieval because Earth Search v1 does not reliably expose the Query extension.',
      runtime: 'cloudflare-pages-functions',
    });
  }

  if (seg[0] === 'items' && seg[1] && method === 'GET') {
    const id = decodeURIComponent(seg[1]);
    const item = await stacItem(id).catch(() => null);
    if (!item) return detail('المرئية غير موجودة. اعمل بحثًا جديدًا ثم اختارها.', 404);
    const normalized = normalizeItem(item);
    if (seg[2] === 'preview') {
      if (!normalized.thumbnail) return detail('المرئية لا توفر معاينة جاهزة من المزود.', 404);
      return new Response(null, { status: 302, headers: { Location: normalized.thumbnail, 'Cache-Control': 'public, max-age=86400' } });
    }
    return json(normalized);
  }

  if (seg[0] === 'processing' && seg[1] === 'estimate' && method === 'POST') {
    const body = await readJson(request);
    try { return json(estimateOutput(body.geometry, Number(body.resolution_m ?? 10))); }
    catch (err) { return detail(err.message, 422); }
  }

  if (seg[0] === 'jobs' || (seg[0] === 'items' && seg[2] === 'download')) {
    return detail('تجهيز واقتصاص المرئيات (GeoTIFF) يحتاج خدمة Python الخلفية لأن Cloudflare Pages Functions لا تشغّل rasterio/GDAL. البحث والمعاينة والتقدير شغالين على Cloudflare.', 501);
  }

  return detail('مسار غير معروف في واجهة v1.', 404);
}

export async function onRequest(context) {
  const origin = context.env && context.env.GEOSOURCE_API_ORIGIN;
  if (origin) {
    const incoming = new URL(context.request.url);
    const target = new URL(incoming.pathname + incoming.search, origin);
    const headers = new Headers(context.request.headers);
    headers.delete('host'); headers.delete('content-length');
    const init = { method: context.request.method, headers, redirect: 'manual' };
    if (!['GET', 'HEAD'].includes(context.request.method)) init.body = context.request.body;
    try {
      const upstream = await fetch(target, init);
      const out = new Headers(upstream.headers);
      out.set('Cache-Control', 'no-store');
      out.set('X-Content-Type-Options', 'nosniff');
      out.set('X-GeoSource-Runtime', 'python-backend');
      return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
    } catch {
      return detail('The GeoSource processing service is unreachable.', 502);
    }
  }
  const response = await handlePages(context.request, new URL(context.request.url));
  const headers = new Headers(response.headers);
  headers.set('X-GeoSource-Runtime', 'cloudflare-pages-functions');
  return new Response(response.body, { status: response.status, headers });
}
