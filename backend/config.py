from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
JOBS_DIR = DATA_DIR / "derived" / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

EARTH_SEARCH_URL = os.getenv("GEOSOURCE_EARTH_SEARCH_URL", "https://earth-search.aws.element84.com/v1").rstrip("/")
EARTH_SEARCH_COLLECTION = "sentinel-2-l2a"
MAX_SEARCH_LIMIT = int(os.getenv("GEOSOURCE_MAX_SEARCH_LIMIT", "60"))
MAX_OUTPUT_PIXELS = int(os.getenv("GEOSOURCE_MAX_OUTPUT_PIXELS", "50000000"))
MAX_AOI_VERTICES = int(os.getenv("GEOSOURCE_MAX_AOI_VERTICES", "12000"))
JOB_RETENTION_HOURS = int(os.getenv("GEOSOURCE_JOB_RETENTION_HOURS", "72"))
HTTP_TIMEOUT_SECONDS = float(os.getenv("GEOSOURCE_HTTP_TIMEOUT_SECONDS", "45"))

_origins = os.getenv("GEOSOURCE_CORS_ORIGINS", "http://localhost:4173,http://127.0.0.1:4173")
CORS_ORIGINS = [item.strip() for item in _origins.split(",") if item.strip()]

# Earth Search serves the public COG assets from AWS S3. Asset URLs are never
# accepted from the browser; the backend only processes URLs returned by STAC.
ALLOWED_ASSET_HOST_SUFFIXES = (
    ".s3.us-west-2.amazonaws.com",
    ".s3.amazonaws.com",
)
ALLOWED_ASSET_HOSTS = {
    "sentinel-cogs.s3.us-west-2.amazonaws.com",
    "sentinel-cogs.s3.amazonaws.com",
}
