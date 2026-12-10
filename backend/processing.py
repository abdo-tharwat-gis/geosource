from __future__ import annotations

import hashlib
import json
import math
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

import numpy as np
import rasterio
from pyproj import CRS, Transformer
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from shapely.geometry import shape, mapping
from shapely.ops import transform as transform_geometry
from shapely.validation import make_valid

from .config import ALLOWED_ASSET_HOSTS, ALLOWED_ASSET_HOST_SUFFIXES, JOBS_DIR, MAX_AOI_VERTICES, MAX_OUTPUT_PIXELS


class ProcessingError(RuntimeError):
    pass


def _valid_asset_href(href: str) -> bool:
    parsed = urlparse(href)
    host = (parsed.hostname or "").lower()
    return parsed.scheme == "https" and (host in ALLOWED_ASSET_HOSTS or any(host.endswith(x) for x in ALLOWED_ASSET_HOST_SUFFIXES))


def validate_aoi(geometry: dict[str, Any]):
    if not isinstance(geometry, dict) or geometry.get("type") not in {"Polygon", "MultiPolygon"}:
        raise ProcessingError("ارسم مضلعًا أو ارفع GeoJSON من نوع Polygon أو MultiPolygon.")
    try:
        geom = make_valid(shape(geometry))
    except Exception as exc:
        raise ProcessingError("هندسة منطقة الدراسة غير صالحة.") from exc
    if geom.is_empty or geom.geom_type not in {"Polygon", "MultiPolygon"}:
        raise ProcessingError("منطقة الدراسة لازم تكون مضلعًا غير فارغ.")
    if not geom.is_valid:
        raise ProcessingError("حدود منطقة الدراسة غير صالحة هندسيًا.")
    if geom.bounds[0] < -180 or geom.bounds[2] > 180 or geom.bounds[1] < -90 or geom.bounds[3] > 90:
        raise ProcessingError("إحداثيات المنطقة لازم تكون WGS84 / EPSG:4326.")
    polygons = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
    vertex_count = sum(len(ring.coords) for polygon in polygons for ring in (polygon.exterior, *polygon.interiors))
    if vertex_count > MAX_AOI_VERTICES:
        raise ProcessingError(f"عدد نقاط المضلع كبير جدًا (الحد {MAX_AOI_VERTICES}). بسّط الحدود قبل التحميل.")
    if geom.area <= 0:
        raise ProcessingError("مساحة منطقة الدراسة صفر.")
    return geom


def choose_utm_crs(geometry_4326) -> str:
    lon = geometry_4326.centroid.x
    lat = geometry_4326.centroid.y
    zone = max(1, min(60, int(math.floor((lon + 180) / 6) + 1)))
    epsg = (32600 if lat >= 0 else 32700) + zone
    return f"EPSG:{epsg}"


def estimate_output(geometry: dict[str, Any], resolution_m: int) -> dict[str, Any]:
    geom = validate_aoi(geometry)
    out_crs = CRS.from_user_input(choose_utm_crs(geom))
    transformer = Transformer.from_crs("EPSG:4326", out_crs, always_xy=True)
    projected = transform_geometry(transformer.transform, geom)
    minx, miny, maxx, maxy = projected.bounds
    width = max(1, math.ceil((maxx - minx) / resolution_m))
    height = max(1, math.ceil((maxy - miny) / resolution_m))
    return {
        "auto_crs": out_crs.to_string(),
        "aoi_area_km2": round(projected.area / 1_000_000, 3),
        "estimated_pixels": width * height,
        "estimated_uncompressed_mb_per_band": round(width * height * 2 / (1024 * 1024), 2),
        "within_processing_limit": (width * height) <= MAX_OUTPUT_PIXELS,
        "processing_pixel_limit": MAX_OUTPUT_PIXELS,
    }


def _band_asset(item: dict[str, Any], key: str) -> dict[str, Any]:
    asset = (item.get("assets") or {}).get(key)
    if not isinstance(asset, dict):
        raise ProcessingError(f"الباند {key} غير موجود في المرئية المحددة.")
    href = asset.get("href")
    if not isinstance(href, str) or not _valid_asset_href(href):
        raise ProcessingError(f"رابط الباند {key} ليس رابط COG عامًا موثوقًا.")
    media = str(asset.get("type") or "").lower()
    if "tiff" not in media and not href.lower().split("?")[0].endswith((".tif", ".tiff")):
        raise ProcessingError(f"الباند {key} ليس GeoTIFF/COG قابلًا للمعالجة.")
    return asset


def process_sentinel2_item(
    item: dict[str, Any],
    aoi_geojson: dict[str, Any],
    band_keys: list[str],
    resolution_m: int,
    output_crs: str,
    output_path: Path,
    progress: Callable[[int, str], None] | None = None,
    cancelled: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    progress = progress or (lambda _p, _s: None)
    cancelled = cancelled or (lambda: False)
    if not band_keys:
        raise ProcessingError("اختار Band واحدًا على الأقل.")
    if len(set(band_keys)) != len(band_keys):
        raise ProcessingError("يوجد Band مكرر في الاختيار.")
    if not (1 <= len(band_keys) <= 15):
        raise ProcessingError("يمكن تنزيل من 1 إلى 15 Band في الملف الواحد.")
    if resolution_m not in {10, 20, 60}:
        raise ProcessingError("الدقة المطلوبة لازم تكون 10 أو 20 أو 60 متر.")

    geom = validate_aoi(aoi_geojson)
    target_crs = CRS.from_user_input(choose_utm_crs(geom) if output_crs.upper() == "AUTO_UTM" else output_crs)
    if not target_crs.is_projected:
        raise ProcessingError("اختار نظام إحداثيات مسقط بوحدة المتر، أو AUTO_UTM.")
    axis_units = [axis.unit_conversion_factor for axis in target_crs.axis_info[:2]]
    if len(axis_units) < 2 or any(not math.isclose(float(unit or 0), 1.0, rel_tol=0, abs_tol=1e-9) for unit in axis_units):
        raise ProcessingError("وحدة نظام الإحداثيات لازم تكون المتر؛ اختار UTM أو إسقاطًا متريًا.")
    to_target = Transformer.from_crs("EPSG:4326", target_crs, always_xy=True)
    projected_geom = transform_geometry(to_target.transform, geom)
    minx, miny, maxx, maxy = projected_geom.bounds
    width = max(1, math.ceil((maxx - minx) / resolution_m))
    height = max(1, math.ceil((maxy - miny) / resolution_m))
    pixels = width * height
    if pixels > MAX_OUTPUT_PIXELS:
        raise ProcessingError(
            f"حجم منطقة الدراسة يتجاوز الحد التشغيلي ({pixels:,} بكسل مقابل {MAX_OUTPUT_PIXELS:,}). "
            "قلل مساحة AOI أو استخدم دقة أخشن."
        )
    transform = from_origin(minx, maxy, resolution_m, resolution_m)
    outside = geometry_mask([mapping(projected_geom)], out_shape=(height, width), transform=transform, invert=False)

    source_metadata: list[dict[str, Any]] = []
    output_path.parent.mkdir(parents=True, exist_ok=True)

    # Inspect every selected asset before creating the output. Sentinel-2
    # reflectance bands are commonly UInt16 while SCL may be UInt8; choosing
    # the first band's dtype would silently truncate later reflectance bands
    # when SCL happened to be selected first. Promote to a common safe dtype.
    source_dtypes: list[np.dtype] = []
    try:
        with rasterio.Env(
            AWS_NO_SIGN_REQUEST="YES",
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.tiff",
            GDAL_HTTP_MULTIRANGE="YES",
            GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
            GDAL_CACHEMAX=256,
        ):
            for key in band_keys:
                asset = _band_asset(item, key)
                with rasterio.open(asset["href"], sharing=False) as src:
                    source_dtypes.append(np.dtype(src.dtypes[0]))
    except Exception as exc:
        raise ProcessingError(f"تعذر فحص أصول المرئيات المختارة. التفاصيل: {str(exc)[:220]}") from exc

    output_dtype = np.result_type(*source_dtypes)
    if np.issubdtype(output_dtype, np.unsignedinteger):
        output_nodata: int | float = 0
    elif np.issubdtype(output_dtype, np.signedinteger):
        output_nodata = int(np.iinfo(output_dtype).min)
    else:
        output_nodata = float("nan")

    props = item.get("properties") or {}
    dt = props.get("datetime") or "unknown-date"
    aoi_json = json.dumps(aoi_geojson, separators=(",", ":"))
    tags = {
        "product": "GeoSource Sentinel-2 L2A AOI Clip",
        "source_provider": "Earth Search / Element 84 / AWS Open Data",
        "source_collection": item.get("collection") or "sentinel-2-l2a",
        "source_item_id": str(item.get("id") or ""),
        "acquisition_datetime": str(dt),
        "eo_cloud_cover_percent": str(props.get("eo:cloud_cover", "")),
        "bands": ",".join(band_keys),
        "output_resolution_m": str(resolution_m),
        "output_crs": target_crs.to_string(),
        "aoi_geometry_sha256": hashlib.sha256(aoi_json.encode("utf-8")).hexdigest(),
        "aoi_geometry_type": str(aoi_geojson.get("type", "")),
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "data_attribution": "Sentinel-2 data from Copernicus; accessed through Earth Search (Element 84) on AWS Open Data.",
        "processing": "AOI mask + reprojection/resampling by Rasterio/GDAL",
    }
    profile = {
        "driver": "GTiff",
        "height": height,
        "width": width,
        "count": len(band_keys),
        "dtype": output_dtype,
        "crs": target_crs,
        "transform": transform,
        "nodata": output_nodata,
        "compress": "deflate",
        "predictor": 2 if np.issubdtype(output_dtype, np.integer) else 3,
        "tiled": True,
        "blockxsize": 512,
        "blockysize": 512,
        "BIGTIFF": "IF_SAFER",
        "interleave": "band",
    }
    try:
        with rasterio.open(output_path, "w", **profile) as dst:
            dst.update_tags(**tags)
            for index, key in enumerate(band_keys, start=1):
                if cancelled():
                    raise ProcessingError("تم إلغاء عملية التحميل.")
                asset = _band_asset(item, key)
                progress(8 + int((index - 1) / len(band_keys) * 72), f"قص وإعادة إسقاط الباند {key} ({index}/{len(band_keys)})")
                try:
                    with rasterio.Env(
                        AWS_NO_SIGN_REQUEST="YES",
                        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.tiff",
                        GDAL_HTTP_MULTIRANGE="YES",
                        GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
                        GDAL_CACHEMAX=256,
                    ):
                        with rasterio.open(asset["href"], sharing=False) as src:
                            src_nodata = src.nodata
                            resampling = Resampling.nearest if key.lower() == "scl" else Resampling.bilinear
                            with WarpedVRT(
                                src,
                                crs=target_crs,
                                transform=transform,
                                width=width,
                                height=height,
                                resampling=resampling,
                                nodata=src_nodata,
                            ) as vrt:
                                masked = vrt.read(1, masked=True)
                                band_array = np.asarray(masked.data, dtype=output_dtype).copy()
                                source_mask = np.ma.getmaskarray(masked)
                                if source_mask.any():
                                    band_array[source_mask] = output_nodata
                                if outside.any():
                                    band_array[outside] = output_nodata
                                dst.write(band_array, index)
                            dst.set_band_description(index, key)
                            raster_band_metadata = (asset.get("raster:bands") or [{}])[0]
                            band_scale = raster_band_metadata.get("scale") if isinstance(raster_band_metadata, dict) else None
                            band_offset = raster_band_metadata.get("offset") if isinstance(raster_band_metadata, dict) else None
                            if band_scale is None:
                                band_scale = src.scales[0] if src.scales else 1.0
                            if band_offset is None:
                                band_offset = src.offsets[0] if src.offsets else 0.0
                            dst.update_tags(index, band_key=key, source_resolution=str([abs(src.transform.a), abs(src.transform.e)]), resampling="nearest" if key.lower() == "scl" else "bilinear", source_scale=str(band_scale), source_offset=str(band_offset))
                            scales = list(dst.scales)
                            offsets = list(dst.offsets)
                            scales[index - 1] = band_scale
                            offsets[index - 1] = band_offset
                            dst.scales = tuple(scales)
                            dst.offsets = tuple(offsets)
                            source_metadata.append({
                                "key": key,
                                "source_crs": src.crs.to_string() if src.crs else None,
                                "source_resolution": [abs(src.transform.a), abs(src.transform.e)],
                                "dtype": src.dtypes[0],
                                "nodata": src_nodata,
                                "scale": band_scale,
                                "offset": band_offset,
                            })
                except ProcessingError:
                    raise
                except Exception as exc:
                    raise ProcessingError(f"تعذر قراءة الباند {key} من COG. التفاصيل: {str(exc)[:220]}") from exc
                del band_array
            if cancelled():
                raise ProcessingError("تم إلغاء عملية التحميل.")
    except Exception:
        output_path.unlink(missing_ok=True)
        raise

    progress(100, "اكتمل إنشاء GeoTIFF")
    return {
        "path": str(output_path),
        "filename": output_path.name,
        "size_bytes": output_path.stat().st_size,
        "width": width,
        "height": height,
        "count": len(band_keys),
        "crs": target_crs.to_string(),
        "resolution_m": resolution_m,
        "bands": band_keys,
        "nodata": output_nodata,
        "aoi_area_km2": round(projected_geom.area / 1_000_000, 3),
        "source_metadata": source_metadata,
        "format": "GeoTIFF",
    }
