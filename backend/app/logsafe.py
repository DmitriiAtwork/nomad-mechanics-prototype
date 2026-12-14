"""Журналы без точных координат (этап 18, #26).

Журнал доступа uvicorn пишет полный путь запроса, а в нём — координаты: `/v1/route?from_lat=…&from_lon=…`
(только если владелец включит передачу геопозиции, ROUTE_ALLOW_DEVICE_ORIGIN) и `/v1/mechanics/search?lat=…&lon=…`
(центр карты). Фильтр огрубляет такие параметры до 2 знаков (~1 км) до записи в журнал. Тела запросов
(например, точка SOS) uvicorn не журналирует. Отключить журнал доступа полностью — `uvicorn --no-access-log`.
"""
import logging
import re

COORD_PARAMS = ('from_lat', 'from_lon', 'lat', 'lon')
_RX = re.compile(r'([?&](?:' + '|'.join(COORD_PARAMS) + r')=)(-?\d+)(?:\.(\d*))?')


def coarse_path(path: str) -> str:
    """`…&lat=43.238123&…` → `…&lat=43.24~&…` (знак «~» — значение огрублено)."""
    def sub(m: re.Match) -> str:
        try:
            return f'{m.group(1)}{round(float(m.group(2) + "." + (m.group(3) or "0")), 2):.2f}~'
        except ValueError:
            return f'{m.group(1)}~'
    return _RX.sub(sub, path) if '?' in path else path


class CoarseCoordsFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        a = record.args
        # uvicorn.access: (client, method, full_path, http_version, status)
        if isinstance(a, tuple) and len(a) >= 3 and isinstance(a[2], str):
            record.args = a[:2] + (coarse_path(a[2]),) + a[3:]
        return True


def install() -> None:
    lg = logging.getLogger('uvicorn.access')
    if not any(isinstance(f, CoarseCoordsFilter) for f in lg.filters):
        lg.addFilter(CoarseCoordsFilter())
