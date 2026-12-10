@echo off
cd /d "%~dp0"
python -c "import fastapi, rasterio, shapely, pyproj, PIL" >nul 2>&1
if errorlevel 1 (
  echo Python GIS dependencies are missing.
  echo Run: python -m pip install -r requirements.txt
  pause
  exit /b 1
)
node server.mjs
pause
