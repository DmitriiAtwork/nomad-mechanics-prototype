# Этап 16 — примеры вызовов API `/v1`

Сгенерировано `backend/scripts/demo_flow.py` против локального API на синтетических данных. `{API}` — адрес API (локально `http://127.0.0.1:8000`). Длинные строки и списки укорочены («…»). Деньги — в тиынах.

### Состояние API и БД

```bash
curl -X GET '{API}/v1/health'
```

Ответ `200`:

```json
{
  "status": "ok",
  "env": "local",
  "db": "PostgreSQL 16.16 (Ubuntu…",
  "postgis": "3.4.2",
  "migration": "0001"
}
```

### Вход rider: запрос кода (тестовый контур)

SMS не отправляется: код приходит в ответе только при APP_ENV=local/test.

```bash
curl -X POST '{API}/v1/auth/otp/request' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900001"}'
```

Ответ `200`:

```json
{
  "sent": false,
  "test_code": "830020",
  "expires_at": "2026-12-11T07:52:34.845795Z"
}
```

### Вход rider: подтверждение кода

```bash
curl -X POST '{API}/v1/auth/otp/verify' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900001", "code": "830020"}'
```

Ответ `200`:

```json
{
  "access_token": "<скрыто>",
  "access_expires_at": "2026-12-11T08:02:34.905730Z",
  "refresh_token": "<скрыто>",
  "token_type": "bearer",
  "account_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "created": false
}
```

### Вход askar: запрос кода (тестовый контур)

SMS не отправляется: код приходит в ответе только при APP_ENV=local/test.

```bash
curl -X POST '{API}/v1/auth/otp/request' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900011"}'
```

Ответ `200`:

```json
{
  "sent": false,
  "test_code": "423102",
  "expires_at": "2026-12-11T07:52:34.924571Z"
}
```

### Вход askar: подтверждение кода

```bash
curl -X POST '{API}/v1/auth/otp/verify' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900011", "code": "423102"}'
```

Ответ `200`:

```json
{
  "access_token": "<скрыто>",
  "access_expires_at": "2026-12-11T08:02:34.947503Z",
  "refresh_token": "<скрыто>",
  "token_type": "bearer",
  "account_id": "f1137639-bcaf-4398-85fd-27b480489619",
  "created": false
}
```

### Мой аккаунт и роли

```bash
curl -X GET '{API}/v1/me' \
  -H 'Authorization: Bearer $TOKEN_RIDER'
```

Ответ `200`:

```json
{
  "id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "phone": "+447700900001",
  "name": "Ilya Sorokin",
  "locale": "ru",
  "country": "KZ",
  "roles": [
    "RIDER"
  ],
  "mechanic_verification": null
}
```

### Гараж

```bash
curl -X GET '{API}/v1/me/vehicles' \
  -H 'Authorization: Bearer $TOKEN_RIDER'
```

Ответ `200`:

```json
[
  {
    "id": "6e52869b-43db-4286-ab58-02872e1326de",
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "mileage_km": 30500,
    "vclass": "adventure_touring",
    "powertrain": "ice",
    "vin": "SYNTH0000000000A1",
    "plate": "000 AAA 02",
    "created_at": "2026-12-11T07:47:31.316523Z"
  },
  {
    "id": "66370008-050e-4eff-b152-25a0fcea5beb",
    "make": "Zero",
    "model": "SR/F",
    "year": 2023,
    "mileage_km": 8200,
    "vclass": "naked",
    "powertrain": "ev",
    "vin": null,
    "plate": null,
    "created_at": "2026-12-11T07:47:31.316523Z"
  }
]
```

### Поиск исполнителей рядом (PostGIS)

```bash
curl -X GET '{API}/v1/mechanics/search?lat=43.238&lon=76.945&radius_km=20&kind=mobile&vehicle_id=6e52869b-43db-4286-ab58-02872e1326de' \
  -H 'Authorization: Bearer $TOKEN_RIDER'
```

Ответ `200`:

```json
[
  {
    "id": "f1137639-bcaf-4398-85fd-27b480489619",
    "display_name": "Askar Nurlanov",
    "about": "Синтетический профиль для локальной проверки",
    "formats": [
      "mobile"
    ],
    "classes": [],
    "powertrains": [
      "ice",
      "hybrid"
    ],
    "radius_km": 30,
    "available": true,
    "verified": true,
    "price_from": {
      "amount": 1000000,
      "currency": "KZT"
    },
    "distance_m": 602,
    "compatibility": "match"
  },
  {
    "id": "39cea0e8-d337-455b-b1f0-3c78ae3f85cc",
    "display_name": "Ruslan B.",
    "about": "Синтетический профиль для локальной проверки",
    "formats": [
      "mobile"
    ],
    "classes": [
      "adventure_touring",
      "dual_sport_enduro",
      "…"
    ],
    "powertrains": [
      "ice",
      "ev",
      "…"
    ],
    "radius_km": 25,
    "available": true,
    "verified": true,
    "price_from": {
      "amount": 1200000,
      "currency": "KZT"
    },
    "distance_m": 2731,
    "compatibility": "match"
  }
]
```

### Создать SOS-заявку

```bash
curl -X POST '{API}/v1/sos' \
  -H 'Authorization: Bearer $TOKEN_RIDER' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"vehicle_id": "6e52869b-43db-4286-ab58-02872e1326de", "problem": "chain", "description": "Цепь слетела", "landmark": "Трасса A-2, 34 км", "point": {"lat": 43.238, "lon": 76.945}, "services": ["mobile"]}'
```

Ответ `201`:

```json
{
  "id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
  "number": "SOS-45001",
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "vehicle": {
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "vclass": "adventure_touring",
    "powertrain": "ice"
  },
  "problem": "chain",
  "description": "Цепь слетела",
  "point": {
    "lat": 43.238,
    "lon": 76.945
  },
  "landmark": "Трасса A-2, 34 км",
  "created_at": "2026-12-11T07:47:35.093658Z",
  "services": [
    {
      "id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
      "sos_id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
      "code": "S1",
      "kind": "mobile",
      "status": "searching",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T07:47:35.093658Z",
      "cancelled_at": null,
      "assignment": null,
      "history": [],
      "offers": [],
      "receive_blocked_reason": null
    }
  ],
  "events": [
    {
      "kind": "sos_created",
      "from_status": null,
      "to_status": null,
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {
        "services": [
          "mobile"
        ]
      },
      "at": "2026-12-11T07:47:35.093658Z"
    }
  ]
}
```

### Лента исполнителя

```bash
curl -X GET '{API}/v1/mechanic/feed' \
  -H 'Authorization: Bearer $TOKEN_ASKAR'
```

Ответ `200`:

```json
[
  {
    "service_id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
    "sos_number": "SOS-45001",
    "kind": "mobile",
    "status": "searching",
    "problem": "chain",
    "vehicle": {
      "make": "Honda",
      "model": "CRF1100L Africa Twin",
      "year": 2021,
      "vclass": "adventure_touring",
      "powertrain": "ice"
    },
    "approx_point": {
      "lat": 43.24,
      "lon": 76.94
    },
    "distance_m": 602,
    "created_at": "2026-12-11T07:47:35.093658Z",
    "my_offer": null
  }
]
```

### Предложение исполнителя

```bash
curl -X POST '{API}/v1/services/f6a47278-9a9b-416f-bbfd-9d1bbef2d67a/offers' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"price": 900000, "eta_min": 20, "comment": "Буду через 20 минут"}'
```

Ответ `201`:

```json
{
  "id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
  "service_id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
  "mechanic": {
    "id": "f1137639-bcaf-4398-85fd-27b480489619",
    "display_name": "Askar Nurlanov",
    "about": "Синтетический профиль для локальной проверки",
    "formats": [
      "mobile"
    ],
    "classes": [],
    "powertrains": [
      "ice",
      "hybrid"
    ],
    "radius_km": 30,
    "available": true,
    "verified": true,
    "price_from": {
      "amount": 1000000,
      "currency": "KZT"
    }
  },
  "price": {
    "amount": 900000,
    "currency": "KZT"
  },
  "eta_min": 20,
  "comment": "Буду через 20 минут",
  "status": "active",
  "created_at": "2026-12-11T07:47:35.212441Z"
}
```

### Явный выбор исполнителя заказчиком

```bash
curl -X POST '{API}/v1/services/f6a47278-9a9b-416f-bbfd-9d1bbef2d67a/pick' \
  -H 'Authorization: Bearer $TOKEN_RIDER' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6"}'
```

Ответ `200`:

```json
{
  "id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
  "number": "SOS-45001",
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "vehicle": {
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "vclass": "adventure_touring",
    "powertrain": "ice"
  },
  "problem": "chain",
  "description": "Цепь слетела",
  "point": {
    "lat": 43.238,
    "lon": 76.945
  },
  "landmark": "Трасса A-2, 34 км",
  "created_at": "2026-12-11T07:47:35.093658Z",
  "services": [
    {
      "id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
      "sos_id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
      "code": "S1",
      "kind": "mobile",
      "status": "assigned",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T07:47:35.093658Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
        "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
        "executor_name": "Askar Nurlanov",
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
        "created_at": "2026-12-11T07:47:35.248040Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
      },
      "history": [
        {
          "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
          "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
          "executor_name": "Askar Nurlanov",
          "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
          "created_at": "2026-12-11T07:47:35.248040Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
        }
      ],
      "offers": [
        {
          "id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
          "service_id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
          "mechanic": {
            "id": "f1137639-bcaf-4398-85fd-27b480489619",
            "display_name": "Askar Nurlanov",
            "about": "Синтетический профиль для локальной проверки",
            "formats": [
              "mobile"
            ],
            "classes": [],
            "powertrains": [
              "ice",
              "hybrid"
            ],
            "radius_km": 30,
            "available": true,
            "verified": true,
            "price_from": {
              "amount": 1000000,
              "currency": "KZT"
            }
          },
          "price": {
            "amount": 900000,
            "currency": "KZT"
          },
          "eta_min": 20,
          "comment": "Буду через 20 минут",
          "status": "accepted",
          "created_at": "2026-12-11T07:47:35.212441Z"
        }
      ],
      "receive_blocked_reason": null
    }
  ],
  "events": [
    {
      "kind": "sos_created",
      "from_status": null,
      "to_status": null,
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {
        "services": [
          "mobile"
        ]
      },
      "at": "2026-12-11T07:47:35.093658Z"
    },
    {
      "kind": "offer",
      "from_status": null,
      "to_status": null,
      "actor_id": "f1137639-bcaf-4398-85fd-27b480489619",
      "data": {
        "price": 900000,
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6"
      },
      "at": "2026-12-11T07:47:35.212441Z"
    },
    "…"
  ]
}
```

### Недопустимый переход (ремонт до сметы)

```bash
curl -X POST '{API}/v1/services/f6a47278-9a9b-416f-bbfd-9d1bbef2d67a/actions' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"action": "start"}'
```

Ответ `409`:

```json
{
  "code": "invalid_transition",
  "message": "start is not allowed in status assigned",
  "details": {
    "status": "assigned",
    "allowed_from": [
      "approved"
    ]
  }
}
```

### Исполнитель выехал

```bash
curl -X POST '{API}/v1/services/f6a47278-9a9b-416f-bbfd-9d1bbef2d67a/actions' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"action": "depart"}'
```

Ответ `200`:

```json
{
  "id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
  "number": "SOS-45001",
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "vehicle": {
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "vclass": "adventure_touring",
    "powertrain": "ice"
  },
  "problem": "chain",
  "description": "Цепь слетела",
  "point": {
    "lat": 43.238,
    "lon": 76.945
  },
  "landmark": "Трасса A-2, 34 км",
  "created_at": "2026-12-11T07:47:35.093658Z",
  "services": [
    {
      "id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
      "sos_id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
      "code": "S1",
      "kind": "mobile",
      "status": "on_way",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T07:47:35.093658Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
        "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
        "executor_name": "Askar Nurlanov",
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
        "created_at": "2026-12-11T07:47:35.248040Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
      },
      "history": [
        {
          "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
          "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
          "executor_name": "Askar Nurlanov",
          "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
          "created_at": "2026-12-11T07:47:35.248040Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
        }
      ],
      "offers": null,
      "receive_blocked_reason": null
    }
  ],
  "events": [
    {
      "kind": "offer",
      "from_status": null,
      "to_status": null,
      "actor_id": "f1137639-bcaf-4398-85fd-27b480489619",
      "data": {
        "price": 900000,
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6"
      },
      "at": "2026-12-11T07:47:35.212441Z"
    },
    {
      "kind": "status",
      "from_status": "searching",
      "to_status": "offers",
      "actor_id": "f1137639-bcaf-4398-85fd-27b480489619",
      "data": {},
      "at": "2026-12-11T07:47:35.212441Z"
    },
    "…"
  ]
}
```

### Исполнитель на месте

```bash
curl -X POST '{API}/v1/services/f6a47278-9a9b-416f-bbfd-9d1bbef2d67a/actions' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"action": "arrive"}'
```

Ответ `200`:

```json
{
  "id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
  "number": "SOS-45001",
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "vehicle": {
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "vclass": "adventure_touring",
    "powertrain": "ice"
  },
  "problem": "chain",
  "description": "Цепь слетела",
  "point": {
    "lat": 43.238,
    "lon": 76.945
  },
  "landmark": "Трасса A-2, 34 км",
  "created_at": "2026-12-11T07:47:35.093658Z",
  "services": [
    {
      "id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
      "sos_id": "6cb4b566-8eb1-4f9e-9324-0b460cc1dcbe",
      "code": "S1",
      "kind": "mobile",
      "status": "arrived",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T07:47:35.093658Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
        "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
        "executor_name": "Askar Nurlanov",
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
        "created_at": "2026-12-11T07:47:35.248040Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
      },
      "history": [
        {
          "id": "dd7991e0-d9da-4d37-acd7-ce42efa86e62",
          "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
          "executor_name": "Askar Nurlanov",
          "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
          "created_at": "2026-12-11T07:47:35.248040Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "360283ec-f1b3-4fa9-86f8-79718762c3e0"
        }
      ],
      "offers": null,
      "receive_blocked_reason": null
    }
  ],
  "events": [
    {
      "kind": "offer",
      "from_status": null,
      "to_status": null,
      "actor_id": "f1137639-bcaf-4398-85fd-27b480489619",
      "data": {
        "price": 900000,
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6"
      },
      "at": "2026-12-11T07:47:35.212441Z"
    },
    {
      "kind": "status",
      "from_status": "searching",
      "to_status": "offers",
      "actor_id": "f1137639-bcaf-4398-85fd-27b480489619",
      "data": {},
      "at": "2026-12-11T07:47:35.212441Z"
    },
    "…"
  ]
}
```

### Смета, версия 1

```bash
curl -X POST '{API}/v1/deals/360283ec-f1b3-4fa9-86f8-79718762c3e0/estimates' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"lines": [{"kind": "work", "title": "Диагностика", "qty": 1, "unit_price": 500000}, {"kind": "part", "title": "Цепь", "qty": 1, "unit_price": 1250000}]}'
```

Ответ `201`:

```json
{
  "id": "360283ec-f1b3-4fa9-86f8-79718762c3e0",
  "type": "sos_service",
  "status": "estimate",
  "service_id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
  "quote_request_id": null,
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
  "currency": "KZT",
  "archived_at": null,
  "archive_reason": null,
  "estimates": [
    {
      "id": "d38148fb-2466-4373-b63c-a83ea4b69860",
      "version": 1,
      "lines": [
        {
          "qty": 1,
          "kind": "work",
          "title": "Диагностика",
          "unit_price": 500000
        },
        {
          "qty": 1,
          "kind": "part",
          "title": "Цепь",
          "unit_price": 1250000
        }
      ],
      "amount": {
        "amount": 1750000,
        "currency": "KZT"
      },
      "totals": {
        "base": {
          "amount": 1750000,
          "currency": "KZT"
        },
        "rider_fee": {
          "amount": 87500,
          "currency": "KZT"
        },
        "total_for_rider": {
          "amount": 1837500,
          "currency": "KZT"
        },
        "commission": {
          "amount": 175000,
          "currency": "KZT"
        },
        "payout": {
          "amount": 1575000,
          "currency": "KZT"
        },
        "rider_fee_bp": 500,
        "commission_bp": 1000
      },
      "created_at": "2026-12-11T07:47:35.378060Z",
      "approved_at": null
    }
  ],
  "work_order": null,
  "events": [
    {
      "kind": "picked",
      "from_status": null,
      "to_status": null,
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
        "executor_id": "f1137639-bcaf-4398-85fd-27b480489619"
      },
      "at": "2026-12-11T07:47:35.248040Z"
    },
    {
      "kind": "status",
      "from_status": "offers",
      "to_status": "assigned",
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {},
      "at": "2026-12-11T07:47:35.248040Z"
    },
    "…"
  ]
}
```

### Согласование сметы и заказ-наряд

```bash
curl -X POST '{API}/v1/deals/360283ec-f1b3-4fa9-86f8-79718762c3e0/approve' \
  -H 'Authorization: Bearer $TOKEN_RIDER' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"version": 1}'
```

Ответ `200`:

```json
{
  "id": "360283ec-f1b3-4fa9-86f8-79718762c3e0",
  "type": "sos_service",
  "status": "approved",
  "service_id": "f6a47278-9a9b-416f-bbfd-9d1bbef2d67a",
  "quote_request_id": null,
  "requester_id": "7525328c-8b32-4b32-999d-618a6281c5db",
  "executor_id": "f1137639-bcaf-4398-85fd-27b480489619",
  "currency": "KZT",
  "archived_at": null,
  "archive_reason": null,
  "estimates": [
    {
      "id": "d38148fb-2466-4373-b63c-a83ea4b69860",
      "version": 1,
      "lines": [
        {
          "qty": 1,
          "kind": "work",
          "title": "Диагностика",
          "unit_price": 500000
        },
        {
          "qty": 1,
          "kind": "part",
          "title": "Цепь",
          "unit_price": 1250000
        }
      ],
      "amount": {
        "amount": 1750000,
        "currency": "KZT"
      },
      "totals": {
        "base": {
          "amount": 1750000,
          "currency": "KZT"
        },
        "rider_fee": {
          "amount": 87500,
          "currency": "KZT"
        },
        "total_for_rider": {
          "amount": 1837500,
          "currency": "KZT"
        },
        "commission": {
          "amount": 175000,
          "currency": "KZT"
        },
        "payout": {
          "amount": 1575000,
          "currency": "KZT"
        },
        "rider_fee_bp": 500,
        "commission_bp": 1000
      },
      "created_at": "2026-12-11T07:47:35.378060Z",
      "approved_at": "2026-12-11T07:47:35.446649Z"
    }
  ],
  "work_order": {
    "id": "d67d0434-669f-4298-afa9-0ed227b77d0e",
    "number": "WO-45001-S1",
    "base_version": 1,
    "created_at": "2026-12-11T07:47:35.438675Z"
  },
  "events": [
    {
      "kind": "picked",
      "from_status": null,
      "to_status": null,
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {
        "offer_id": "5ba72ee7-8bf4-4923-83cc-4d1166f377c6",
        "executor_id": "f1137639-bcaf-4398-85fd-27b480489619"
      },
      "at": "2026-12-11T07:47:35.248040Z"
    },
    {
      "kind": "status",
      "from_status": "offers",
      "to_status": "assigned",
      "actor_id": "7525328c-8b32-4b32-999d-618a6281c5db",
      "data": {},
      "at": "2026-12-11T07:47:35.248040Z"
    },
    "…"
  ]
}
```

### Чужая сделка недоступна

```bash
curl -X GET '{API}/v1/deals/d21bfffd-153c-45cc-8aee-c4b53f8feae8' \
  -H 'Authorization: Bearer $TOKEN_ASKAR'
```

Ответ `404`:

```json
{
  "code": "not_found",
  "message": "deal not found",
  "details": null
}
```
