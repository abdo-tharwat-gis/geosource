from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx

from .config import (
    ALLOWED_ASSET_HOSTS,
    ALLOWED_ASSET_HOST_SUFFIXES,
    EARTH_SEARCH_COLLECTION,
    EARTH_SEARCH_URL,
    HTTP_TIMEOUT_SECONDS,
    MAX_SEARCH_LIMIT,
)

S2_BAND_LABELS = {
    "coastal": ("B01 · ساحلي", 60),
    "blue": ("B02 · أزرق", 10),
    "green": ("B03 · أخضر", 10),
    "red": ("B04 · أحمر", 10),
    "rededge1": ("B05 · Red Edge 1", 20),
    "rededge2": ("B06 · Red Edge 2", 20),
    "rededge3": ("B07 · Red Edge 3", 20),
    "nir": ("B08 · NIR", 10),
    "nir08": ("B8A · Narrow NIR", 20),
    "nir09": ("B09 · Water Vapour", 60),
    "swir16": ("B11 · SWIR 1", 20),
    "swir22": ("B12 · SWIR 2", 20),
    "scl": ("SCL · تصنيف السطح", 20),
    "aot": ("AOT · Aerosol Optical Thickness", 10),
    "wvp": ("WVP · Water Vapour", 10),
}


def _is_allowed_asset_href(href: str) -> bool:
    parsed = urlparse(href)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    return host in ALLOWED_ASSET_HOSTS or any(host.endswith(suffix) for suffix in ALLOWED_ASSET_HOST_SUFFIXES)


def _asset_band(asset_key: str, asset: dict[str, Any]) -> tuple[str, int] | None:
    key = asset_key.lower()
    title = str(asset.get("title") or "").lower()
    if key in S2_BAND_LABELS:
        return S2_BAND_LABELS[key]
    # Earth Search STAC item schemas have changed over time. Inspect the
    # alternate asset title and EO band metadata instead of assuming one name.
    eo_bands = asset.get("eo:bands") or asset.get("raster:bands") or []
    common_names = [str(b.get("common_name") or "").lower() for b in eo_bands if isinstance(b, dict)]
    aliases = {
        "coastal": ("B01 · ساحلي", 60), "blue": ("B02 · أزرق", 10),
        "green": ("B03 · أخضر", 10), "red": ("B04 · أحمر", 10),
        "rededge1": ("B05 · Red Edge 1", 20), "rededge2": ("B06 · Red Edge 2", 20),
        "rededge3": ("B07 · Red Edge 3", 20), "nir": ("B08 · NIR", 10),
        "nir08": ("B8A · Narrow NIR", 20), "nir09": ("B09 · Water Vapour", 60),
        "swir16": ("B11 · SWIR 1", 20), "swir22": ("B12 · SWIR 2", 20),
    }
    for name in common_names:
        if name in aliases:
            return aliases[name]
    for key_or_title in (key, title):
        for alias, meta in aliases.items():
            if alias in key_or_title:
                return meta
        # COG names commonly contain a Sentinel band code, e.g. B04 or B8A.
        import re
        match = re.search(r"\bb(0[1-9]|1[12]|8a)\b", key_or_title, re.I)
        if match:
            code = match.group(1).lower()
            mapping = {"01": "coastal", "02": "blue", "03": "green", "04": "red", "05": "rededge1", "06": "rededge2", "07": "rededge3", "08": "nir", "8a": "nir08", "09": "nir09", "11": "swir16", "12": "swir22"}
            return aliases[mapping[code]]
    return None


def normalize_item(item: dict[str, Any]) -> dict[str, Any]:
    props = item.get("properties") or {}
    assets = item.get("assets") or {}
    bands: list[dict[str, Any]] = []
    preview = None

    for key, asset in assets.items():
        if not isinstance(asset, dict):
            continue
        href = asset.get("href")
        roles = asset.get("roles") or []
        media_type = str(asset.get("type") or "").lower()
        title = str(asset.get("title") or key)
        is_browser_image = ("image/png" in media_type or "image/jpeg" in media_type or
                            (isinstance(href, str) and href.lower().split("?")[0].endswith((".png", ".jpg", ".jpeg"))))
        if key.lower() in {"thumbnail", "rendered_preview", "visual", "overview"} and href and str(href).startswith("https://") and is_browser_image:
            if preview is None:
                preview = href
        # Keep only GeoTIFF raster data assets that the processor can open.
        is_tiff = "tiff" in media_type or (isinstance(href, str) and href.lower().split("?")[0].endswith((".tif", ".tiff")))
        if not href or not is_tiff or not _is_allowed_asset_href(str(href)):
            continue
        band_meta = _asset_band(key, asset)
        if not band_meta:
            continue
        label, nominal_resolution = band_meta
        band_meta_json = (asset.get("eo:bands") or asset.get("raster:bands") or [{}])[0]
        bands.append({
            "key": key,
            "label": label,
            "resolution_m": int((asset.get("gsd") or nominal_resolution) if isinstance(asset.get("gsd") or nominal_resolution, (int, float)) else nominal_resolution),
            "title": title,
            "media_type": asset.get("type"),
            "roles": roles,
            "href_available": True,
            "common_name": band_meta_json.get("common_name") if isinstance(band_meta_json, dict) else None,
        })

    bands.sort(key=lambda b: (b["resolution_m"], b["key"]))
    dt = props.get("datetime") or props.get("start_datetime")
    return {
        "id": item.get("id"),
        "collection": item.get("collection") or EARTH_SEARCH_COLLECTION,
        "datetime": dt,
        "date": dt[:10] if isinstance(dt, str) else None,
        "cloud_cover": props.get("eo:cloud_cover"),
        "platform": props.get("platform") or props.get("constellation") or "Sentinel-2",
        "instrument": props.get("instruments"),
        "mgrs_tile": props.get("s2:mgrs_tile") or props.get("mgrs:utm_zone"),
        "gsd": props.get("gsd"),
        "epsg": (item.get("properties") or {}).get("proj:epsg"),
        "bbox": item.get("bbox"),
        "geometry": item.get("geometry"),
        "thumbnail": preview,
        "bands": bands,
        "license": props.get("license") or "Sentinel data — Copernicus open data terms",
        "provider": "Earth Search / Element 84 · AWS Open Data",
        "source_url": f"{EARTH_SEARCH_URL}/collections/{item.get('collection') or EARTH_SEARCH_COLLECTION}/items/{item.get('id')}",
        "_raw": item,
    }


async def search_sentinel2(
    geometry: dict[str, Any],
    start_date: str,
    end_date: str,
    cloud_cover_max: float,
    limit: int,
) -> tuple[list[dict[str, Any]], str | None]:
    limit = max(1, min(int(limit), MAX_SEARCH_LIMIT))
    body: dict[str, Any] = {
        "collections": [EARTH_SEARCH_COLLECTION],
        "intersects": geometry,
        "datetime": f"{start_date}T00:00:00Z/{end_date}T23:59:59Z",
        "limit": 100,
        # Earth Search v1 documents sorting but does not consistently support
        # the STAC Query extension; filter cloud percentage locally and page.
        "sortby": [
            {"field": "properties.eo:cloud_cover", "direction": "asc"},
            {"field": "properties.datetime", "direction": "desc"},
        ],
    }
    headers = {"Accept": "application/geo+json, application/json", "Content-Type": "application/json"}
    collected: list[dict[str, Any]] = []
    next_link: str | None = None
    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, follow_redirects=True) as client:
        method = "POST"
        request_url = f"{EARTH_SEARCH_URL}/search"
        request_body: dict[str, Any] | None = body
        # Page at most six times (600 candidate scenes); the low-cloud sort
        # usually means the requested number is reached much earlier.
        for _page in range(6):
            response = await client.request(method, request_url, json=request_body if method == "POST" else None, headers=headers)
            response.raise_for_status()
            payload = response.json()
            for feature in payload.get("features") or []:
                properties = feature.get("properties") or {}
                cloud = properties.get("eo:cloud_cover")
                if cloud is not None and float(cloud) <= float(cloud_cover_max):
                    collected.append(normalize_item(feature))
                    if len(collected) >= limit:
                        break
            if len(collected) >= limit:
                next_link = next((link.get("href") for link in payload.get("links", []) if link.get("rel") == "next"), None)
                break
            next_item = next((link for link in payload.get("links", []) if link.get("rel") == "next"), None)
            if not next_item:
                break
            next_link = next_item.get("href")
            method = str(next_item.get("method") or "GET").upper()
            request_url = next_link or request_url
            request_body = next_item.get("body") if method == "POST" else None
            if not request_url:
                break
    return collected[:limit], next_link


def parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None
