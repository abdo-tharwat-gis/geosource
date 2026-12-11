/* Client-side AOI clip -> GeoTIFF, no server.
   Reads the public Sentinel-2 COGs with HTTP range requests (geotiff.js),
   cuts the AOI window, and writes a real georeferenced multi-band GeoTIFF
   (uncompressed, UTM GeoKeys) that any GIS can open. */
(() => {
  'use strict';
  const GEOTIFF_CDN = 'https://unpkg.com/geotiff@2.1.3/dist-browser/geotiff.js';
  let libPromise = null;

  function loadLibrary() {
    if (window.GeoTIFF) return Promise.resolve(window.GeoTIFF);
    if (libPromise) return libPromise;
    libPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GEOTIFF_CDN;
      script.async = true;
      script.onload = () => (window.GeoTIFF ? resolve(window.GeoTIFF) : reject(new Error('مكتبة قراءة COG لم تُحمّل.')));
      script.onerror = () => reject(new Error('تعذر تحميل مكتبة قراءة COG من الشبكة.'));
      document.head.appendChild(script);
    });
    return libPromise;
  }

  // ---- WGS84 -> UTM (same math the estimate endpoint uses) ----
  function utmForward(lon, lat, zone) {
    const a = 6378137.0, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
    const lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
    const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lon0);
    const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
      - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
      + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
      - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
    const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
    const y = k0 * (M + N * Math.tan(phi) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
      + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));
    return [x, y];
  }

  function aoiCoords(geometry) {
    const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
    return rings.flat();
  }

  function aoiBoundsUtm(geometry, zone) {
    const pts = aoiCoords(geometry).map(([lon, lat]) => utmForward(lon, lat, zone));
    return {
      minX: Math.min(...pts.map(p => p[0])), maxX: Math.max(...pts.map(p => p[0])),
      minY: Math.min(...pts.map(p => p[1])), maxY: Math.max(...pts.map(p => p[1])),
    };
  }

  function zoneFor(geometry) {
    const pts = aoiCoords(geometry);
    const lon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const zone = Math.max(1, Math.min(60, Math.floor((lon + 180) / 6) + 1));
    return { zone, hemisphere: lat >= 0 ? 326 : 327 };
  }

  function pointInPolygon(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  // ---- minimal little-endian GeoTIFF writer (uncompressed, chunky) ----
  function writeGeoTiff({ width, height, bands, sampleFormat, originX, originY, pixelScaleX, pixelScaleY, epsg }) {
    const bandCount = bands.length;
    const bytesPerSample = sampleFormat === 3 ? 4 : sampleFormat === 2 ? 2 : sampleFormat === 8 ? 1 : 2;
    const pixelBytes = width * height * bandCount * bytesPerSample;
    const entries = [];
    const extra = []; // {tag, data:Uint8Array} appended after pixel data region
    const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8 };

    // Header: 8 bytes; IFD written first, then extras, then pixels.
    // We place: header(8) + IFD + values + pixel data.
    const numEntries = 14;
    const ifdSize = 2 + numEntries * 12 + 4;
    let cursor = 8 + ifdSize;

    const push = (tag, type, values) => {
      const count = values.length;
      const byteLen = count * typeSize[type];
      let offset = 0, inline = null;
      if (byteLen <= 4) {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        values.forEach((v, i) => {
          if (type === 3) dv.setUint16(i * 2, v, true);
          else if (type === 4) dv.setUint32(i * 4, v, true);
          else if (type === 1) dv.setUint8(i, v);
        });
        inline = new Uint8Array(buf);
      } else {
        offset = cursor;
        const buf = new Uint8Array(byteLen);
        const dv = new DataView(buf.buffer);
        values.forEach((v, i) => {
          if (type === 3) dv.setUint16(i * 2, v, true);
          else if (type === 4) dv.setUint32(i * 4, v, true);
          else if (type === 12) dv.setFloat64(i * 8, v, true);
          else if (type === 11) dv.setFloat32(i * 4, v, true);
        });
        extra.push({ offset, data: buf });
        cursor += byteLen;
        if (cursor % 2) cursor += 1;
      }
      entries.push({ tag, type, count, inline, offset });
    };

    const bits = new Array(bandCount).fill(bytesPerSample * 8);
    const sampleFmts = new Array(bandCount).fill(sampleFormat);

    // GeoKeys: GTModelType=1 (projected), GTRasterType=1 (PixelIsArea), ProjectedCSType=epsg
    const geoKeys = [1, 1, 0, 3, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, epsg];

    push(256, 4, [width]);
    push(257, 4, [height]);
    push(258, 3, bits);
    push(259, 3, [1]);
    push(262, 3, [1]);
    push(277, 3, [bandCount]);
    push(278, 4, [height]);
    push(279, 4, [pixelBytes]);
    push(284, 3, [1]);
    push(339, 3, sampleFmts);
    push(33550, 12, [pixelScaleX, pixelScaleY, 0]);
    push(33922, 12, [0, 0, 0, originX, originY, 0]);
    push(34735, 3, geoKeys);
    // StripOffsets placeholder resolved after layout
    const stripEntryIndex = entries.length;
    push(273, 4, [0]);

    // Layout: header | IFD | extra values | pixel data
    const pixelOffset = cursor;
    entries[stripEntryIndex].inline = (() => {
      const buf = new ArrayBuffer(4); new DataView(buf).setUint32(0, pixelOffset, true); return new Uint8Array(buf);
    })();

    const total = pixelOffset + pixelBytes;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    // TIFF header (little endian)
    out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, 8, true);
    dv.setUint16(8, numEntries, true);
    let p = 10;
    entries.sort((a, b) => a.tag - b.tag).forEach((e) => {
      dv.setUint16(p, e.tag, true);
      dv.setUint16(p + 2, e.type, true);
      dv.setUint32(p + 4, e.count, true);
      if (e.inline) out.set(e.inline, p + 8);
      else dv.setUint32(p + 8, e.offset, true);
      p += 12;
    });
    dv.setUint32(p, 0, true);
    extra.forEach((x) => out.set(x.data, x.offset));

    // Interleave pixels
    let q = pixelOffset;
    const planeLen = width * height;
    if (bytesPerSample === 2) {
      for (let i = 0; i < planeLen; i += 1) {
        for (let b = 0; b < bandCount; b += 1) { dv.setUint16(q, bands[b][i] || 0, true); q += 2; }
      }
    } else {
      for (let i = 0; i < planeLen; i += 1) {
        for (let b = 0; b < bandCount; b += 1) { out[q] = bands[b][i] || 0; q += 1; }
      }
    }
    return out;
  }

  async function clipScene({ item, geometry, bandKeys, resolution, onProgress }) {
    const GeoTIFF = await loadLibrary();
    const { zone, hemisphere } = zoneFor(geometry);
    const epsg = Number(`${hemisphere}${String(zone).padStart(2, '0')}`);
    const aoi = aoiBoundsUtm(geometry, zone);
    const aoiRingUtm = aoiCoords(geometry).map(([lon, lat]) => utmForward(lon, lat, zone));

    const outWidth = Math.max(1, Math.ceil((aoi.maxX - aoi.minX) / resolution));
    const outHeight = Math.max(1, Math.ceil((aoi.maxY - aoi.minY) / resolution));
    if (outWidth * outHeight > 50000000) throw new Error('المخرج أكبر من الحد المسموح (50 مليون بكسل). قلل المنطقة أو ارفع الدقة.');

    const bandsMeta = (item.bands || []).filter((b) => bandKeys.includes(b.key));
    if (!bandsMeta.length) throw new Error('اختار Band واحدًا على الأقل.');
    const missing = bandsMeta.filter((b) => !b.href);
    if (missing.length) throw new Error('روابط الباندات مش متاحة من الفهرس. أعد البحث وجرب تاني.');

    const planes = [];
    let nodata = 0;
    let firstScale = null;
    for (let idx = 0; idx < bandsMeta.length; idx += 1) {
      const band = bandsMeta[idx];
      if (onProgress) onProgress(Math.round((idx / bandsMeta.length) * 80), `قراءة ${band.label || band.key}`);
      const tiff = await GeoTIFF.fromUrl(band.href, { allowFullFile: false });
      const image = await tiff.getImage();
      const [srcOriginX, srcOriginY] = image.getOrigin();
      const [srcResX, srcResY] = image.getResolution();
      const srcWidth = image.getWidth(), srcHeight = image.getHeight();
      const scaleX = Math.abs(srcResX), scaleY = Math.abs(srcResY);
      if (!firstScale) firstScale = [scaleX, scaleY];

      // source pixel window covering the AOI
      let sx0 = Math.floor((aoi.minX - srcOriginX) / srcResX);
      let sx1 = Math.ceil((aoi.maxX - srcOriginX) / srcResX);
      let sy0 = Math.floor((aoi.maxY - srcOriginY) / srcResY); // srcResY negative
      let sy1 = Math.ceil((aoi.minY - srcOriginY) / srcResY);
      sx0 = Math.max(0, sx0); sy0 = Math.max(0, sy0);
      sx1 = Math.min(srcWidth, sx1); sy1 = Math.min(srcHeight, sy1);
      if (sx1 <= sx0 || sy1 <= sy0) throw new Error('منطقة الدراسة خارج نطاق هذا المشهد.');
      const window = [sx0, sy0, sx1, sy1];
      const [raster] = await image.readRasters({ window, samples: [0], interleave: false });
      const srcW = sx1 - sx0, srcH = sy1 - sy0;
      nodata = Number(image.getGDALNoData ? (image.getGDALNoData() ?? 0) : 0) || 0;

      // nearest-neighbour resample into the common output grid
      const out = new Uint16Array(outWidth * outHeight);
      for (let j = 0; j < outHeight; j += 1) {
        const mapY = aoi.maxY - (j + 0.5) * resolution;
        const sj = Math.floor((mapY - srcOriginY) / srcResY);
        if (sj < sy0 || sj >= sy1) continue;
        const rowBase = (sj - sy0) * srcW;
        for (let i = 0; i < outWidth; i += 1) {
          const mapX = aoi.minX + (i + 0.5) * resolution;
          const si = Math.floor((mapX - srcOriginX) / srcResX);
          if (si < sx0 || si >= sx1) continue;
          out[j * outWidth + i] = raster[rowBase + (si - sx0)] || 0;
        }
      }
      // mask pixels outside the drawn polygon
      if (idx === 0) {
        for (let j = 0; j < outHeight; j += 1) {
          const mapY = aoi.maxY - (j + 0.5) * resolution;
          for (let i = 0; i < outWidth; i += 1) {
            const mapX = aoi.minX + (i + 0.5) * resolution;
            if (!pointInPolygon(mapX, mapY, aoiRingUtm)) out[j * outWidth + i] = nodata;
          }
        }
      }
      planes.push(out);
    }

    if (onProgress) onProgress(88, 'كتابة ملف GeoTIFF');
    const bytes = writeGeoTiff({
      width: outWidth, height: outHeight, bands: planes, sampleFormat: 1,
      originX: aoi.minX, originY: aoi.maxY,
      pixelScaleX: resolution, pixelScaleY: resolution, epsg,
    });
    if (onProgress) onProgress(100, 'الملف جاهز');
    return {
      blob: new Blob([bytes], { type: 'image/tiff' }),
      bytes,
      width: outWidth, height: outHeight, epsg,
      bounds: [aoi.minX, aoi.minY, aoi.maxX, aoi.maxY],
      pixelSize: resolution,
      bands: bandsMeta.map((b) => b.key),
    };
  }

  async function verify(bytes) {
    const GeoTIFF = await loadLibrary();
    const tiff = await GeoTIFF.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const image = await tiff.getImage();
    const geoKeys = image.getGeoKeys();
    return {
      width: image.getWidth(), height: image.getHeight(),
      bands: image.getSamplesPerPixel(),
      pixelScale: image.getResolution(),
      origin: image.getOrigin(),
      epsg: geoKeys.ProjectedCSTypeGeoKey || geoKeys.GeographicTypeGeoKey || null,
      bytes: bytes.byteLength,
    };
  }

  window.GeoSourceClip = { clipScene, verify, loadLibrary, utmForward };
})();
