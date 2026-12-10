from __future__ import annotations

import threading
import uuid
import shutil
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .config import CORS_ORIGINS, JOBS_DIR, MAX_SEARCH_LIMIT, JOB_RETENTION_HOURS
from .processing import ProcessingError, estimate_output, process_sentinel2_item, validate_aoi
from .stac import search_sentinel2
from .preview import build_preview, preview_path

def _cleanup_old_job_files() -> None:
    cutoff = time.time() - JOB_RETENTION_HOURS * 3600
    for entry in JOBS_DIR.iterdir():
        try:
            if entry.stat().st_mtime < cutoff:
                shutil.rmtree(entry) if entry.is_dir() else entry.unlink(missing_ok=True)
        except OSError:
            continue


_cleanup_old_job_files()

app = FastAPI(
    title="GeoSource Processing API",
    version="0.4.0",
    description="STAC discovery and on-demand Sentinel-2 L2A AOI clipping to GeoTIFF.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS or ["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# STAC records are cached in process memory for the life of the API worker.
# The frontend cannot submit raw asset URLs; it references only item IDs here.
ITEMS: dict[str, dict[str, Any]] = {}
JOBS: dict[str, dict[str, Any]] = {}
LOCK = threading.RLock()


class SearchRequest(BaseModel):
    geometry: dict[str, Any]
    start_date: date
    end_date: date
    cloud_cover_max: float = Field(default=20, ge=0, le=100)
    limit: int = Field(default=24, ge=1, le=MAX_SEARCH_LIMIT)


class EstimateRequest(BaseModel):
    geometry: dict[str, Any]
    resolution_m: int = Field(default=10, ge=10, le=60)


class DownloadRequest(BaseModel):
    geometry: dict[str, Any]
    band_keys: list[str] = Field(min_length=1, max_length=15)
    resolution_m: int = Field(default=10)
    output_crs: str = Field(default="AUTO_UTM", max_length=64)


def _public_item(item: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in item.items() if key != "_raw"}


def _job_snapshot(job: dict[str, Any]) -> dict[str, Any]:
    allowed = ("id", "status", "progress", "stage", "created_at", "updated_at", "item_id", "result", "error")
    result = job.get("result")
    if isinstance(result, dict):
        result = {key: value for key, value in result.items() if key != "path"}
    snapshot = {key: job.get(key) for key in allowed if key in job}
    if "result" in snapshot:
        snapshot["result"] = result
    return snapshot


def _set_job(job_id: str, **values: Any) -> None:
    with LOCK:
        job = JOBS.get(job_id)
        if job:
            job.update(values)
            job["updated_at"] = datetime.now(timezone.utc).isoformat()


def _run_download(job_id: str, item: dict[str, Any], request: DownloadRequest, cancel_flag: threading.Event) -> None:
    job_dir = JOBS_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    safe_id = "".join(c if c.isalnum() or c in "-_." else "_" for c in str(item.get("id", "sentinel2")))[:80]
    out_path = job_dir / f"{safe_id}_AOI_{request.resolution_m}m_{job_id[:8]}.tif"
    try:
        _set_job(job_id, status="running", progress=3, stage="تجهيز منطقة الدراسة والمرئية")
        result = process_sentinel2_item(
            item=item["_raw"],
            aoi_geojson=request.geometry,
            band_keys=request.band_keys,
            resolution_m=request.resolution_m,
            output_crs=request.output_crs,
            output_path=out_path,
            progress=lambda progress, stage: _set_job(job_id, progress=progress, stage=stage),
            cancelled=cancel_flag.is_set,
        )
        if cancel_flag.is_set():
            out_path.unlink(missing_ok=True)
            _set_job(job_id, status="cancelled", progress=0, stage="تم إلغاء التحميل")
            return
        result["download_url"] = f"/api/v1/jobs/{job_id}/download"
        _set_job(job_id, status="completed", progress=100, stage="ملف GeoTIFF جاهز", result=result)
    except ProcessingError as exc:
        if cancel_flag.is_set() or "إلغاء" in str(exc):
            _set_job(job_id, status="cancelled", progress=0, stage="تم إلغاء التحميل")
        else:
            _set_job(job_id, status="error", progress=0, stage="فشل إنشاء الملف", error=str(exc))
        out_path.unlink(missing_ok=True)
    except Exception as exc:  # keep implementation details out of public responses
        _set_job(job_id, status="error", progress=0, stage="فشل غير متوقع", error=f"خطأ داخلي أثناء تجهيز المرئية: {str(exc)[:220]}")
        out_path.unlink(missing_ok=True)


@app.get("/api/v1/health")
def health():
    return {
        "status": "ok",
        "service": "GeoSource Processing API",
        "version": app.version,
        "engines": {"stac_discovery": True, "sentinel2_cog_clip": True, "gdal_rasterio": True},
        "supported_products": ["sentinel-2-l2a"],
    }


@app.get("/api/v1/capabilities")
def capabilities():
    return {
        "providers": [
            {
                "id": "earth-search",
                "name": "Earth Search / AWS Open Data",
                "collections": ["sentinel-2-l2a"],
                "status": "enabled",
                "search": True,
                "download_clip": True,
                "authentication": "not required for the public Sentinel-2 COG collection",
                "note": "Public Sentinel-2 L2A COG assets. Availability and throughput follow the upstream provider's service terms.",
            },
            {
                "id": "copernicus-data-space",
                "name": "Copernicus Data Space Ecosystem",
                "collections": ["sentinel-1-grd", "sentinel-2-l2a", "landsat-8-9-l1"],
                "status": "catalogue-reference-only",
                "search": False,
                "download_clip": False,
                "authentication": "OAuth2 required for many product downloads",
                "note": "Connector intentionally not marked active until authenticated download/asset processing is implemented and tested.",
            },
        ],
        "output_formats": ["GeoTIFF"],
        "operations": ["AOI mask", "reprojection", "resampling", "multi-band stack"],
        "resolutions_m": [10, 20, 60],
    }


@app.post("/api/v1/discovery/search")
async def discovery_search(request: SearchRequest):
    if request.end_date < request.start_date:
        raise HTTPException(status_code=422, detail="تاريخ النهاية لازم يكون بعد تاريخ البداية.")
    try:
        validate_aoi(request.geometry)
    except ProcessingError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        items, next_link = await search_sentinel2(
            geometry=request.geometry,
            start_date=request.start_date.isoformat(),
            end_date=request.end_date.isoformat(),
            cloud_cover_max=request.cloud_cover_max,
            limit=request.limit,
        )
    except Exception as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        detail = "تعذر الاتصال بفهرس Earth Search الآن. حاول مرة أخرى لاحقًا."
        if status:
            detail = f"فهرس Earth Search رجع HTTP {status}. حاول تقليل الفترة الزمنية أو إعادة المحاولة."
        raise HTTPException(status_code=502, detail=detail) from exc
    with LOCK:
        for item in items:
            ITEMS[str(item["id"])] = item
    return {
        "provider": "earth-search",
        "collection": "sentinel-2-l2a",
        "count": len(items),
        "items": [_public_item(item) for item in items],
        "has_more": bool(next_link),
        "note": "Cloud cover is filtered after STAC retrieval because Earth Search v1 does not reliably expose the Query extension.",
    }


@app.get("/api/v1/items/{item_id}")
def item_details(item_id: str):
    with LOCK:
        item = ITEMS.get(item_id)
    if not item:
        raise HTTPException(status_code=404, detail="المرئية غير موجودة في الذاكرة الحالية. اعمل بحثًا جديدًا ثم اختارها.")
    return _public_item(item)


@app.get("/api/v1/items/{item_id}/preview")
def item_preview(item_id: str):
    with LOCK:
        item = ITEMS.get(item_id)
    if not item:
        raise HTTPException(status_code=404, detail="المرئية غير موجودة في الذاكرة الحالية. اعمل بحثًا جديدًا.")
    path = preview_path(item_id)
    if not path.is_file():
        try:
            build_preview(item["_raw"], path)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"تعذر إنشاء معاينة RGB للمشهد: {str(exc)[:200]}") from exc
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/api/v1/processing/estimate")
def processing_estimate(request: EstimateRequest):
    try:
        if request.resolution_m not in {10, 20, 60}:
            raise ProcessingError("الدقة المتاحة 10 أو 20 أو 60 متر.")
        return estimate_output(request.geometry, request.resolution_m)
    except ProcessingError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/v1/items/{item_id}/download")
def create_download(item_id: str, request: DownloadRequest):
    try:
        validate_aoi(request.geometry)
    except ProcessingError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if request.resolution_m not in {10, 20, 60}:
        raise HTTPException(status_code=422, detail="الدقة المتاحة 10 أو 20 أو 60 متر.")
    if not request.band_keys or len(request.band_keys) > 15:
        raise HTTPException(status_code=422, detail="اختار من 1 إلى 15 Band.")
    with LOCK:
        item = ITEMS.get(item_id)
        if not item:
            raise HTTPException(status_code=404, detail="المرئية انتهت من الذاكرة. اعمل بحثًا جديدًا.")
        available = {band["key"] for band in item.get("bands", [])}
        if any(key not in available for key in request.band_keys):
            raise HTTPException(status_code=422, detail="واحد أو أكثر من الـBands المختارة غير متاح في هذه المرئية.")
        job_id = uuid.uuid4().hex
        cancel_flag = threading.Event()
        _CANCEL_FLAGS[job_id] = cancel_flag
        now = datetime.now(timezone.utc).isoformat()
        JOBS[job_id] = {
            "id": job_id,
            "status": "queued",
            "progress": 0,
            "stage": "في قائمة الانتظار",
            "created_at": now,
            "updated_at": now,
            "item_id": item_id,
            "result": None,
            "error": None,
        }
    thread = threading.Thread(target=_run_download, args=(job_id, item, request, cancel_flag), daemon=True)
    thread.start()
    return _job_snapshot(JOBS[job_id])


@app.get("/api/v1/jobs/{job_id}")
def get_job(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="مهمة التنزيل غير موجودة.")
        return _job_snapshot(job)


@app.post("/api/v1/jobs/{job_id}/cancel")
def cancel_job(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
        flag = _CANCEL_FLAGS.get(job_id)
        if not job or not flag:
            raise HTTPException(status_code=404, detail="مهمة التنزيل غير موجودة.")
        if job["status"] in {"completed", "error", "cancelled"}:
            return _job_snapshot(job)
        flag.set()
        job.update(status="cancelling", stage="جاري إيقاف المهمة")
        return _job_snapshot(job)


@app.get("/api/v1/jobs/{job_id}/download")
def download_job_file(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
        result = job.get("result") if job else None
    if not result:
        raise HTTPException(status_code=409, detail="الملف لم يجهز بعد.")
    path = Path(result["path"]).resolve()
    if JOBS_DIR.resolve() not in path.parents or not path.is_file():
        raise HTTPException(status_code=404, detail="ملف التنزيل غير موجود على الخادم.")
    return FileResponse(path, media_type="image/tiff", filename=result["filename"], headers={"Cache-Control": "no-store"})


@app.get("/api/v1/jobs")
def list_jobs():
    with LOCK:
        values = sorted(JOBS.values(), key=lambda j: j.get("created_at", ""), reverse=True)[:50]
        return {"jobs": [_job_snapshot(job) for job in values]}
