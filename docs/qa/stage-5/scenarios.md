# Этап 5 — таблица сценариев совместимости (автотест `dev/test_stage5.py`, 08.12.2026)

Исполнители (ДЕМО): 1 — Askar Nurlanov (механик), 2 — Ruslan Kim (выездной), 3 — Steppe Moto Works (мотосервис), 4 — Tengri Garage (мотосервис, классы и установки не заявлены), 5 — Dmitry Volkov (электрика, EV с отметкой квалификации), 7 — Alatau Moto Tow (эвакуатор).
Уровни: ok — подходит; unc — совместимость не подтверждена; none — мотоцикл не указан, совместимость не проверялась; «не подходят» — показаны отдельным списком с причиной.

| Сценарий | Критерии | Подходят / не подтверждено | Не подходят | Итог |
|---|---|---|---|---|
| ICE_adv | {"cls": "adv", "pwr": "ice"} | {1: 'ok', 2: 'ok', 5: 'ok', 3: 'ok', 7: 'ok', 4: 'unc'} | [] | PASS |
| EV_naked | {"cls": "naked", "pwr": "ev"} | {5: 'ok', 7: 'ok', 4: 'unc'} | [1, 2, 3] | PASS |
| hybrid_scooter | {"cls": "scooter", "pwr": "hybrid"} | {2: 'ok', 5: 'ok', 7: 'ok', 4: 'unc'} | [1, 3] | PASS |
| unknown_both | {"cls": "unknown", "pwr": "unknown"} | {1: 'unc', 2: 'unc', 5: 'unc', 3: 'unc', 7: 'unc', 4: 'unc'} | [] | PASS |
| unknown_cls_ice | {"cls": "unknown", "pwr": "ice"} | {1: 'unc', 2: 'unc', 5: 'unc', 3: 'unc', 7: 'unc', 4: 'unc'} | [] | PASS |
| pwr_match_not_cls | {"cls": "scooter", "pwr": "ice"} | {2: 'ok', 5: 'ok', 7: 'ok', 4: 'unc'} | [1, 3] | PASS |
| cls_match_not_pwr | {"cls": "adv", "pwr": "ev"} | {5: 'ok', 7: 'ok', 4: 'unc'} | [1, 2, 3] | PASS |
| incompatible_class_susp | {"cls": "cruiser", "pwr": "ice", "svc": "susp"} | {3: 'ok'} | [1] | PASS |
| evhv_only_qualified | {"svc": "evhv", "cls": "naked", "pwr": "ev"} | {5: 'ok'} | [] | PASS |
| tow_kind | {"kind": "tow", "cls": "moped", "pwr": "ev"} | {7: 'ok'} | [] | PASS |
| no_bike_no_check | {} | {1: 'none', 2: 'none', 5: 'none', 3: 'none', 7: 'none', 4: 'none'} | [] | PASS |
