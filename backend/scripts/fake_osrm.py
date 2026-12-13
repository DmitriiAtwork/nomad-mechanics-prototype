#!/usr/bin/env python3
"""ЗАГЛУШКА OSRM для проверок без сети (этап 18): отвечает в формате OSRM /route/v1/driving, линия — ломаная
по сетке между точками. НЕ дорожная сеть и не поставщик: только проверка цепочки клиент → API → поставщик → линия.
Реальный дорожный маршрут проверяется с ROUTER_URL реального OSRM (docs/stage-18/ROUTING.md).

    python scripts/fake_osrm.py 5005            # ответ Ok
    FAKE_OSRM_CODE=NoRoute python scripts/fake_osrm.py 5005
"""
import json
import math
import os
import re
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

CODE = os.environ.get('FAKE_OSRM_CODE', 'Ok')


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        m = re.match(r'^/route/v1/driving/([-\d.]+),([-\d.]+);([-\d.]+),([-\d.]+)', self.path)
        if not m:
            self.send_response(404); self.end_headers(); return
        x1, y1, x2, y2 = map(float, m.groups())
        if CODE != 'Ok':
            body = {'code': CODE, 'message': 'stub', 'routes': []}
            self.send_response(400)
        else:
            pts = [[x1, y1], [x1, (y1 + y2) / 2], [(x1 + x2) / 2, (y1 + y2) / 2], [(x1 + x2) / 2, y2], [x2, y2]]
            d = sum(math.dist(a, b) for a, b in zip(pts, pts[1:])) * 111_000 * 0.85
            body = {'code': 'Ok', 'routes': [{'distance': d, 'duration': d / 9.0, 'geometry': {'type': 'LineString', 'coordinates': pts}}]}
            self.send_response(200)
        self.send_header('content-type', 'application/json'); self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    HTTPServer(('127.0.0.1', int(sys.argv[1] if len(sys.argv) > 1 else 5005)), H).serve_forever()
