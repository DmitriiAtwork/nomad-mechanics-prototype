"""Этап 18 (#25): каталог и файлы офлайн-регионов — только файлы манифеста, Range для возобновления."""
import hashlib
import json

from app.config import get_settings


def _region(tmp_path, monkeypatch):
    d = tmp_path / 'test-r'
    (d / 'fonts' / 'Noto Sans Regular').mkdir(parents=True)
    data = bytes(range(256)) * 40
    (d / 'tiles.pmtiles').write_bytes(data)
    (d / 'fonts' / 'Noto Sans Regular' / '0-255.pbf').write_bytes(b'glyphs')
    (d / 'secret.txt').write_text('not in manifest')
    files = [{'path': 'tiles.pmtiles', 'bytes': len(data), 'md5': hashlib.md5(data).hexdigest()},
             {'path': 'fonts/Noto Sans Regular/0-255.pbf', 'bytes': 6, 'md5': hashlib.md5(b'glyphs').hexdigest()}]
    (d / 'manifest.json').write_text(json.dumps({'id': 'test-r', 'name': 'Тест', 'version': 'v1', 'bounds': [1, 2, 3, 4],
                                                 'minzoom': 0, 'maxzoom': 14, 'files': files, 'total_bytes': len(data) + 6}))
    (tmp_path / 'bad id').mkdir()
    monkeypatch.setattr(get_settings(), 'offline_dir', str(tmp_path))
    return data


def test_catalog_and_files(client, tmp_path, monkeypatch):
    data = _region(tmp_path, monkeypatch)
    r = client.get('/v1/offline/regions')
    assert r.status_code == 200
    assert [x['id'] for x in r.json()] == ['test-r'] and r.json()[0]['files_url'] == '/v1/offline/files/test-r/'
    f = client.get('/v1/offline/files/test-r/tiles.pmtiles')
    assert f.status_code == 200 and f.content == data
    g = client.get('/v1/offline/files/test-r/fonts/Noto Sans Regular/0-255.pbf')
    assert g.status_code == 200 and g.content == b'glyphs'


def test_range_for_resume(client, tmp_path, monkeypatch):
    data = _region(tmp_path, monkeypatch)
    r = client.get('/v1/offline/files/test-r/tiles.pmtiles', headers={'Range': 'bytes=100-199'})
    assert r.status_code == 206 and r.content == data[100:200]


def test_only_manifest_files_no_traversal(client, tmp_path, monkeypatch):
    _region(tmp_path, monkeypatch)
    for p in ('/v1/offline/files/test-r/secret.txt', '/v1/offline/files/test-r/fonts%2F..%2F..%2Fsecret.txt',
              '/v1/offline/files/nope/tiles.pmtiles', '/v1/offline/files/test-r/%2e%2e/x'):
        assert client.get(p).status_code == 404, p


def test_empty_catalog_when_no_dir(client, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), 'offline_dir', str(tmp_path / 'missing'))
    assert client.get('/v1/offline/regions').json() == []
