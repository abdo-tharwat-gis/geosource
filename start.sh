#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! python3 -c "import fastapi, rasterio, shapely, pyproj, PIL" >/dev/null 2>&1; then
  echo "Python GIS dependencies are missing. Run: python3 -m pip install -r requirements.txt"
  exit 1
fi
node server.mjs
