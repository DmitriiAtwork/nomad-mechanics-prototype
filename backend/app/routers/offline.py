"""Офлайн-регионы карты (этап 18, #25, B-005): каталог и файлы собранных регионов.

Регион собирается заранее (mobile/tools/offline/build_region.mjs) в папку OFFLINE_DIR/<id>/ с manifest.json.
API только раздаёт готовые файлы: публичные тайл-серверы приложением для массовой загрузки не используются.
Каталог и файлы — без авторизации: это открытые картографические данные (ODbL), без сведений о пользователях.
Файлы отдаются с поддержкой Range (Starlette FileResponse) — для возобновления загрузки.
"""
import json
import os
import re

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse

from ..config import get_settings
from ..errors import not_found
from ..schemas import Error

router = APIRouter(prefix='/v1/offline', tags=['offline'])
GET = router.get
ID = re.compile(r'^[a-z0-9-]{1,40}$')


def _root() -> str:
    d = get_settings().offline_dir
    return d if os.path.isabs(d) else os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), d)


def _manifest(region_id: str) -> dict | None:
    if not ID.match(region_id):
        return None
    p = os.path.join(_root(), region_id, 'manifest.json')
    if not os.path.isfile(p):
        return None
    with open(p, encoding='utf-8') as f:
        return json.load(f)


@GET('/regions', responses={200: {'description': 'Каталог регионов: manifest + адрес файлов'}})
def regions(request: Request):
    root = _root()
    out = []
    if os.path.isdir(root):
        for rid in sorted(os.listdir(root)):
            m = _manifest(rid)
            if m:
                out.append({**m, 'files_url': f'/v1/offline/files/{rid}/'})
    return out


@GET('/files/{region_id}/{file_path:path}', responses={404: {'model': Error}})
def region_file(region_id: str, file_path: str):
    m = _manifest(region_id)
    allowed = {f['path'] for f in (m or {}).get('files', [])} | {'manifest.json'}
    if m is None or file_path not in allowed:          # только файлы из манифеста — без обхода каталогов
        raise not_found('offline_file')
    base = os.path.realpath(os.path.join(_root(), region_id))
    full = os.path.realpath(os.path.join(base, file_path))
    if not full.startswith(base + os.sep) or not os.path.isfile(full):
        raise not_found('offline_file')
    media = 'application/json' if full.endswith('.json') else 'application/octet-stream'
    return FileResponse(full, media_type=media, headers={'Cache-Control': 'no-store'})
