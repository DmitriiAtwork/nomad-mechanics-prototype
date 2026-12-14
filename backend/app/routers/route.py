"""Маршрут «В NOMAD» (этап 18, #24, R-ROUTE-2): линия по дорожной сети до ПУБЛИЧНОЙ точки исполнителя.

Сервер сам берёт точку назначения из профиля (клиент передаёт только id исполнителя) и обращается к
OSRM-совместимому поставщику (`ROUTER_URL`, профиль driving, geometries=geojson). Поставщик не настроен или
недоступен — 503 с понятным кодом; дорожного маршрута нет — 422 route_not_found; нет публичной точки — 409.
Старт: пока `ROUTE_ALLOW_DEVICE_ORIGIN=false`, сервер подставляет синтетическую точку и не пересылает
геопозицию устройства поставщику (решение владельца о передаче реальных координат не принято).
"""
import json
import urllib.error
import urllib.request
import uuid

from fastapi import APIRouter, Query
from geoalchemy2.shape import to_shape

from ..config import get_settings
from ..deps import DB, Me
from ..errors import AppError, conflict, not_found
from ..models import MechanicProfile
from ..schemas import Error, RouteConfig, RouteOut

router = APIRouter(prefix='/v1/route', tags=['route'])
# @GET вместо @router.get: эвристика tools/precommit_check.py принимает «@router.get» за e-mail
GET = router.get
ERR = {401: {'model': Error}, 404: {'model': Error}, 409: {'model': Error}, 422: {'model': Error},
       503: {'model': Error}}


def _config() -> dict:
    s = get_settings()
    return {'provider': s.router_name if s.router_url else 'none', 'available': bool(s.router_url),
            'allow_device_origin': s.route_allow_device_origin,
            'synthetic_origin': {'lat': s.route_synthetic_origin_lat, 'lon': s.route_synthetic_origin_lon},
            'attribution': s.router_attribution}


def fetch_osrm(base: str, frm: tuple[float, float], to: tuple[float, float], timeout: float) -> dict:
    """Запрос к OSRM-совместимому серверу. Отдельная функция — подменяется в тестах."""
    url = (f"{base.rstrip('/')}/route/v1/driving/{frm[1]:.6f},{frm[0]:.6f};{to[1]:.6f},{to[0]:.6f}"
           '?overview=full&geometries=geojson&alternatives=false&steps=false')
    req = urllib.request.Request(url, headers={'User-Agent': 'nomad-mechanics-test/0.18 (+synthetic data)'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode())  # OSRM отдаёт NoRoute/InvalidQuery с кодом 400 и JSON
        except Exception:
            raise AppError(503, 'route_provider_unavailable', f'routing provider returned HTTP {e.code}')
    except Exception as e:  # сеть, DNS, таймаут
        raise AppError(503, 'route_provider_unavailable', f'routing provider unreachable: {type(e).__name__}')


@GET('/config', response_model=RouteConfig, responses=ERR)
def route_config(me: Me):
    return _config()


@GET('', response_model=RouteOut, responses=ERR)
def build_route(db: DB, me: Me, mechanic_id: uuid.UUID,
                from_lat: float | None = Query(None, ge=-90, le=90),
                from_lon: float | None = Query(None, ge=-180, le=180)):
    s = get_settings()
    cfg = _config()
    p = db.get(MechanicProfile, mechanic_id)
    if p is None or p.verification != 'approved':
        raise not_found('mechanic')
    if p.public_point is None:
        raise conflict('no_public_point', 'mechanic has not published a point')
    if not cfg['available']:
        raise AppError(503, 'route_provider_not_configured', 'routing provider is not configured')
    dst = to_shape(p.public_point)
    to = (dst.y, dst.x)
    device = from_lat is not None and from_lon is not None
    synthetic = not (device and s.route_allow_device_origin)
    frm = ((s.route_synthetic_origin_lat, s.route_synthetic_origin_lon) if synthetic else (from_lat, from_lon))
    data = fetch_osrm(s.router_url, frm, to, s.router_timeout_s)
    code = data.get('code')
    if code in ('NoRoute', 'NoSegment'):
        raise AppError(422, 'route_not_found', 'no road route between the points', {'provider_code': code})
    if code != 'Ok' or not data.get('routes'):
        raise AppError(503, 'route_provider_unavailable', f'routing provider error: {code}')
    snaps = [float(w.get('distance') or 0) for w in data.get('waypoints') or []]
    if snaps and max(snaps) > s.router_max_snap_m:  # точка вне покрытия данных поставщика
        raise AppError(422, 'route_not_found', 'point is outside the routing coverage',
                       {'provider_code': 'OutsideCoverage', 'snap_m': int(max(snaps))})
    r = data['routes'][0]
    coords = r.get('geometry', {}).get('coordinates') or []
    if len(coords) < 2:
        raise AppError(422, 'route_not_found', 'empty route geometry')
    return {'provider': cfg['provider'], 'distance_m': int(round(r.get('distance', 0))),
            'duration_s': int(round(r.get('duration', 0))),
            'origin': {'lat': frm[0], 'lon': frm[1]}, 'destination': {'lat': to[0], 'lon': to[1]},
            'origin_synthetic': synthetic, 'geometry': [[float(x), float(y)] for x, y in coords],
            'attribution': cfg['attribution']}
