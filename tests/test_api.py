from fastapi.testclient import TestClient

from backend import main


def test_health_and_capabilities():
    client = TestClient(main.app)
    health = client.get('/api/v1/health')
    assert health.status_code == 200
    assert health.json()['engines']['sentinel2_cog_clip'] is True
    caps = client.get('/api/v1/capabilities').json()
    assert caps['providers'][0]['id'] == 'earth-search'
    assert caps['providers'][0]['download_clip'] is True
    assert caps['providers'][1]['download_clip'] is False


def test_search_caches_normalized_item(monkeypatch):
    item = {
        'id': 'S2_TEST_SCENE',
        'collection': 'sentinel-2-l2a',
        'datetime': '2026-12-01T09:30:00Z',
        'date': '2026-12-01',
        'cloud_cover': 2.4,
        'platform': 'sentinel-2b',
        'mgrs_tile': '36RUV',
        'bands': [{'key': 'red', 'label': 'B04 · أحمر', 'resolution_m': 10}],
        '_raw': {'id': 'S2_TEST_SCENE'},
    }

    async def fake_search(**kwargs):
        assert kwargs['cloud_cover_max'] == 15
        return [item], None

    monkeypatch.setattr(main, 'search_sentinel2', fake_search)
    client = TestClient(main.app)
    response = client.post('/api/v1/discovery/search', json={
        'geometry': {
            'type': 'Polygon',
            'coordinates': [[[31.2, 30.0], [31.21, 30.0], [31.21, 30.01], [31.2, 30.01], [31.2, 30.0]]],
        },
        'start_date': '2026-11-01',
        'end_date': '2026-12-10',
        'cloud_cover_max': 15,
        'limit': 12,
    })
    assert response.status_code == 200
    assert response.json()['count'] == 1
    assert '_raw' not in response.json()['items'][0]
    cached = client.get('/api/v1/items/S2_TEST_SCENE')
    assert cached.status_code == 200
    assert cached.json()['bands'][0]['key'] == 'red'


def test_search_rejects_invalid_aoi_before_provider_call(monkeypatch):
    async def should_not_run(**kwargs):
        raise AssertionError('provider must not be called for invalid geometry')

    monkeypatch.setattr(main, 'search_sentinel2', should_not_run)
    client = TestClient(main.app)
    response = client.post('/api/v1/discovery/search', json={
        'geometry': {'type': 'Point', 'coordinates': [31.2, 30.0]},
        'start_date': '2026-11-01',
        'end_date': '2026-12-10',
    })
    assert response.status_code == 422
