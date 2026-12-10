from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling

from .config import ALLOWED_ASSET_HOSTS, ALLOWED_ASSET_HOST_SUFFIXES, JOBS_DIR
from .processing import _valid_asset_href

PREVIEW_DIR = JOBS_DIR.parent / "previews"
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)


def _find_rgb_assets(item: dict[str, Any]) -> dict[str, str]:
    wanted = {"red": None, "green": None, "blue": None}
    for key, asset in (item.get("assets") or {}).items():
        if not isinstance(asset, dict) or not isinstance(asset.get("href"), str):
            continue
        href = asset["href"]
        media = str(asset.get("type") or "").lower()
        if not _valid_asset_href(href) or ("tiff" not in media and not href.lower().split("?")[0].endswith((".tif", ".tiff"))):
            continue
        key_l = key.lower()
        aliases = {"red": ("red", "b04"), "green": ("green", "b03"), "blue": ("blue", "b02")}
        for color, names in aliases.items():
            if key_l in names or any(name in str(asset.get("title") or "").lower() for name in names):
                wanted[color] = href
    if any(value is None for value in wanted.values()):
        raise ValueError("المرئية لا توفر باندات RGB الثلاثة اللازمة للمعاينة.")
    return wanted  # type: ignore[return-value]


def _stretch(array: np.ma.MaskedArray) -> np.ndarray:
    values = np.asarray(array.filled(0), dtype=np.float32)
    valid = (~np.ma.getmaskarray(array)) & np.isfinite(values) & (values > 0)
    if not np.any(valid):
        return np.zeros(values.shape, dtype=np.uint8)
    low, high = np.percentile(values[valid], [2, 98])
    if high <= low:
        high = low + 1
    stretched = np.clip((values - low) / (high - low), 0, 1)
    # Mild gamma brightens dark vegetation/urban detail in a quicklook only.
    stretched = np.power(stretched, 0.85) * 255
    stretched[~valid] = 0
    return stretched.astype(np.uint8)


def build_preview(item: dict[str, Any], output_path: Path, size: int = 512) -> Path:
    assets = _find_rgb_assets(item)
    channels: list[np.ndarray] = []
    with rasterio.Env(
        AWS_NO_SIGN_REQUEST="YES",
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif,.tiff",
        GDAL_HTTP_MULTIRANGE="YES",
        GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
        GDAL_CACHEMAX=128,
    ):
        for color in ("red", "green", "blue"):
            with rasterio.open(assets[color], sharing=False) as src:
                image = src.read(1, out_shape=(size, size), masked=True, resampling=Resampling.average)
                channels.append(_stretch(image))
    rgb = np.dstack(channels)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgb, mode="RGB").save(output_path, format="JPEG", quality=86, optimize=True)
    return output_path


def preview_path(item_id: str) -> Path:
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", item_id)[:100]
    return PREVIEW_DIR / f"{safe}.jpg"
