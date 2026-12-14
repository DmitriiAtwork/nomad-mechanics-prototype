# Этап 18 · свой OSRM: сквозная проверка (test-monaco, #26)

Запуск 2026-12-14T21:42:45+0500, `backend/scripts/osrm_check.py test-monaco`. Свой OSRM v26.4.0 (профиль car, CH), данные: Project-OSRM/osrm-backend v26.4.0 test/data/monaco.osm.pbf (выгрузка OSM 2016, ODbL); дата данных OSM 2016-03-05T00:26:02Z; ODbL 1.0. Синтетический старт (43.7311, 7.4166), публичная точка — синтетический исполнитель «steppe» в локальной БД. Реальная геолокация не используется.

| Итог | Проверка | Данные |
|---|---|---|
| PASS | рабочая конфигурация: свой OSRM подключён через ROUTER_URL, передача геопозиции выключена | {"provider": "osrm-test-monaco", "available": true, "allow_device_origin": false, "synthetic_origin": {"lat": 43.7311, "lon": 7.4166}, "attribution": "Маршрут: OSRM · данные © участники OpenStreetMap"} |
| PASS | маршрут «В NOMAD» до публичной точки (центр): дорожная геометрия своего OSRM | 1742 м по дорогам (по прямой 1294 м, ×1.35), 125 с, 132 вершин, 25 вершин на дорогах графа (макс. 0.0 м), 27 мс через API |
| PASS | маршрут «В NOMAD» до публичной точки (Кап-д'Ай (Франция), за границей Монако): дорожная геометрия своего OSRM | 2193 м по дорогам (по прямой 1452 м, ×1.51), 255 с, 102 вершин, 25 вершин на дорогах графа (макс. 0.0 м), 9 мс через API |
| PASS | точка вне покрытия данных → 422 route_not_found (OutsideCoverage), а не ложный маршрут | {"code": "route_not_found", "message": "point is outside the routing coverage", "details": {"provider_code": "OutsideCoverage", "snap_m": 19056}} |
| PASS | нет публичной точки → 409 no_public_point | no_public_point |
| PASS | поставщик недоступен → 503 route_provider_unavailable | routing provider unreachable: URLError |
| PASS | рабочая конфигурация: присланная «геопозиция» не уходит в OSRM, старт синтетический | в журнале OSRM только синтетический старт |
| PASS | изолированный экземпляр (ROUTE_ALLOW_DEVICE_ORIGIN=true): старт от подставной геопозиции | 2694 м от 43.747,7.433 |
| PASS | журнал доступа API: координаты огрублены (2 знака), точных нет | INFO:     127.0.0.1:47490 - "GET /v1/route?mechanic_id=167aeeb2-ca50-432a-a2c7-0bafbf8bc490&from_lat=43.75~&from_lon=7.43~ HTTP/1.1" 200 OK |
| PASS | рабочая настройка osrm-routed --verbosity WARNING: координаты запросов в журнал не пишутся | строк журнала после запроса: 0 |

Итого: 10 / 10 PASS.

## Измерения

- Подготовка графа: PBF 1.8 МБ → граф 2.2 МБ; extract 0 с (пик ОЗУ 67 МиБ), contract 0 с (пик 49 МиБ).
- Ответ API с маршрутом (20 запросов): медиана 6.7 мс, максимум 10.3 мс.
- центр: {'distance_m': 1742, 'straight_m': 1294, 'duration_s': 125, 'vertices': 132, 'api_ms': 27}
- Кап-д'Ай (Франция), за границей Монако: {'distance_m': 2193, 'straight_m': 1452, 'duration_s': 255, 'vertices': 102, 'api_ms': 9}
