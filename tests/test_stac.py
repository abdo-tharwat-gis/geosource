from backend.stac import normalize_item


def test_normalize_item_keeps_only_trusted_cog_band_assets():
    base = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/example"
    item = {
        "id": "S2A_TEST_SCENE",
        "collection": "sentinel-2-l2a",
        "bbox": [31.1, 29.9, 31.3, 30.1],
        "geometry": {"type": "Polygon", "coordinates": []},
        "properties": {
            "datetime": "2026-12-01T08:30:00Z",
            "eo:cloud_cover": 3.2,
            "platform": "sentinel-2a",
            "s2:mgrs_tile": "36RUV",
        },
        "assets": {
            "blue": {"href": f"{base}/B02.tif", "type": "image/tiff; application=geotiff"},
            "green": {"href": f"{base}/B03.tif", "type": "image/tiff; application=geotiff"},
            "red": {"href": f"{base}/B04.tif", "type": "image/tiff; application=geotiff"},
            "nir": {"href": f"{base}/B08.tif", "type": "image/tiff; application=geotiff"},
            "jp2_unsupported": {"href": f"{base}/B11.jp2", "type": "image/jp2"},
            "unexpected_host": {"href": "https://example.com/red.tif", "type": "image/tiff"},
            "thumbnail": {"href": "https://example.com/thumbnail.jpg", "type": "image/jpeg"},
        },
    }

    result = normalize_item(item)
    assert result["id"] == "S2A_TEST_SCENE"
    assert result["cloud_cover"] == 3.2
    assert result["mgrs_tile"] == "36RUV"
    assert {band["key"] for band in result["bands"]} == {"blue", "green", "red", "nir"}
    assert result["thumbnail"] == "https://example.com/thumbnail.jpg"
    assert "_raw" in result
