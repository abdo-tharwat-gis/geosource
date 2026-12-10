from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from pyproj import Transformer
from shapely.geometry import shape
from shapely.ops import transform as transform_geometry

from backend import processing

AOI = {
    "type": "Polygon",
    "coordinates": [[[31.200, 30.000], [31.210, 30.000], [31.210, 30.010], [31.200, 30.010], [31.200, 30.000]]],
}


def test_validate_aoi_and_utm():
    geom = processing.validate_aoi(AOI)
    assert geom.is_valid
    assert processing.choose_utm_crs(geom) == "EPSG:32636"


def test_rejects_geojson_point():
    try:
        processing.validate_aoi({"type": "Point", "coordinates": [31.2, 30.0]})
    except processing.ProcessingError as exc:
        assert "Polygon" in str(exc)
    else:
        raise AssertionError("Point AOI should be rejected")


def test_estimate_is_positive():
    value = processing.estimate_output(AOI, 10)
    assert value["estimated_pixels"] > 0
    assert value["aoi_area_km2"] > 0
    assert value["auto_crs"] == "EPSG:32636"


def test_local_raster_clip_to_geotiff(tmp_path, monkeypatch):
    # A local synthetic raster exercises the same Rasterio crop/reproject/write
    # path without requiring an external COG request during automated tests.
    src_path = tmp_path / "synthetic.tif"
    transformer = Transformer.from_crs("EPSG:4326", "EPSG:32636", always_xy=True)
    projected_aoi = transform_geometry(transformer.transform, shape(AOI))
    minx, miny, maxx, maxy = projected_aoi.bounds
    left, top = minx - 1000, maxy + 1000
    width = int((maxx - minx + 2000) / 10)
    height = int((maxy - miny + 2000) / 10)
    data = np.full((height, width), 1500, dtype=np.uint16)
    with rasterio.open(
        src_path, "w", driver="GTiff", width=width, height=height, count=1,
        dtype="uint16", crs="EPSG:32636", transform=from_origin(left, top, 10, 10), nodata=0,
    ) as dst:
        dst.write(data, 1)

    monkeypatch.setattr(processing, "_band_asset", lambda _item, _key: {"href": str(src_path), "type": "image/tiff; application=geotiff; profile=cloud-optimized"})
    output = tmp_path / "clipped.tif"
    item = {"id": "S2_TEST", "collection": "sentinel-2-l2a", "properties": {"datetime": "2026-01-01T10:00:00Z", "eo:cloud_cover": 3}}
    result = processing.process_sentinel2_item(item, AOI, ["red"], 10, "EPSG:32636", output)

    assert output.exists()
    assert result["format"] == "GeoTIFF"
    with rasterio.open(output) as ds:
        assert ds.count == 1
        assert ds.crs.to_epsg() == 32636
        assert ds.tags()["source_item_id"] == "S2_TEST"
        assert np.max(ds.read(1)) == 1500
        assert np.any(ds.read(1) == 0), "pixels outside the AOI should be masked"


def test_mixed_band_types_promote_output_without_truncation(tmp_path, monkeypatch):
    transformer = Transformer.from_crs("EPSG:4326", "EPSG:32636", always_xy=True)
    projected_aoi = transform_geometry(transformer.transform, shape(AOI))
    minx, miny, maxx, maxy = projected_aoi.bounds
    left, top = minx - 1000, maxy + 1000
    width = int((maxx - minx + 2000) / 10)
    height = int((maxy - miny + 2000) / 10)
    transform = from_origin(left, top, 10, 10)

    scl_path = tmp_path / "scl.tif"
    red_path = tmp_path / "red.tif"
    for path, dtype, value in ((scl_path, "uint8", 4), (red_path, "uint16", 1500)):
        with rasterio.open(
            path, "w", driver="GTiff", width=width, height=height, count=1,
            dtype=dtype, crs="EPSG:32636", transform=transform, nodata=0,
        ) as dst:
            dst.write(np.full((height, width), value, dtype=dtype), 1)

    assets = {
        "scl": {"href": str(scl_path), "type": "image/tiff; application=geotiff"},
        "red": {
            "href": str(red_path), "type": "image/tiff; application=geotiff",
            "raster:bands": [{"scale": 0.0001, "offset": -0.1}],
        },
    }
    monkeypatch.setattr(processing, "_band_asset", lambda _item, key: assets[key])
    output = tmp_path / "mixed.tif"
    processing.process_sentinel2_item(
        {"id": "S2_MIXED", "collection": "sentinel-2-l2a", "properties": {}},
        AOI, ["scl", "red"], 10, "EPSG:32636", output,
    )

    with rasterio.open(output) as ds:
        assert ds.dtypes == ("uint16", "uint16")
        assert int(ds.read(2).max()) == 1500
        assert ds.scales[1] == 0.0001
        assert ds.offsets[1] == -0.1


def test_rejects_projected_crs_in_feet():
    try:
        processing.process_sentinel2_item(
            {"id": "S2_TEST", "properties": {}, "assets": {}},
            AOI, ["red"], 10, "EPSG:2277", Path("/tmp/should-not-be-created.tif"),
        )
    except processing.ProcessingError as exc:
        assert "المتر" in str(exc)
    else:
        raise AssertionError("A projected CRS in US feet must be rejected")
