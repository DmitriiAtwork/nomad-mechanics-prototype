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
  "migration": "0002"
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
  "test_code": "385538",
  "expires_at": "2026-12-11T10:03:14.057384Z"
}
```

### Вход rider: подтверждение кода

```bash
curl -X POST '{API}/v1/auth/otp/verify' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900001", "code": "385538"}'
```

Ответ `200`:

```json
{
  "access_token": "<скрыто>",
  "access_expires_at": "2026-12-11T10:13:14.091878Z",
  "refresh_token": "<скрыто>",
  "token_type": "bearer",
  "account_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
  "test_code": "983868",
  "expires_at": "2026-12-11T10:03:14.109474Z"
}
```

### Вход askar: подтверждение кода

```bash
curl -X POST '{API}/v1/auth/otp/verify' \
  -H 'Content-Type: application/json' -d '{"phone": "+447700900011", "code": "983868"}'
```

Ответ `200`:

```json
{
  "access_token": "<скрыто>",
  "access_expires_at": "2026-12-11T10:13:14.129243Z",
  "refresh_token": "<скрыто>",
  "token_type": "bearer",
  "account_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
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
  "id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
    "id": "c5319167-ee4f-4d34-be7d-c2ce0a4bbe59",
    "make": "Honda",
    "model": "CRF1100L Africa Twin",
    "year": 2021,
    "mileage_km": 30500,
    "vclass": "adventure_touring",
    "powertrain": "ice",
    "vin": "SYNTH0000000000A1",
    "plate": "000 AAA 02",
    "created_at": "2026-12-11T09:58:10.384197Z"
  },
  {
    "id": "3339ee09-764d-4866-b9d7-daa1683ebaaf",
    "make": "Zero",
    "model": "SR/F",
    "year": 2023,
    "mileage_km": 8200,
    "vclass": "naked",
    "powertrain": "ev",
    "vin": null,
    "plate": null,
    "created_at": "2026-12-11T09:58:10.384197Z"
  }
]
```

### Поиск исполнителей рядом (PostGIS)

```bash
curl -X GET '{API}/v1/mechanics/search?lat=43.238&lon=76.945&radius_km=20&kind=mobile&vehicle_id=c5319167-ee4f-4d34-be7d-c2ce0a4bbe59' \
  -H 'Authorization: Bearer $TOKEN_RIDER'
```

Ответ `200`:

```json
[
  {
    "id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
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
    "id": "e87742e0-f2a9-4381-9551-ed54b13f71dc",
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
  -H 'Content-Type: application/json' -d '{"vehicle_id": "c5319167-ee4f-4d34-be7d-c2ce0a4bbe59", "problem": "chain", "description": "Цепь слетела", "landmark": "Трасса A-2, 34 км", "point": {"lat": 43.238, "lon": 76.945}, "services": ["mobile"]}'
```

Ответ `201`:

```json
{
  "id": "197016d4-8637-4899-a887-e1a01cb156bc",
  "number": "SOS-45001",
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
  "created_at": "2026-12-11T09:58:14.256028Z",
  "services": [
    {
      "id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
      "sos_id": "197016d4-8637-4899-a887-e1a01cb156bc",
      "code": "S1",
      "kind": "mobile",
      "status": "searching",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T09:58:14.256028Z",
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
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {
        "services": [
          "mobile"
        ]
      },
      "at": "2026-12-11T09:58:14.256028Z"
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
    "service_id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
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
    "created_at": "2026-12-11T09:58:14.256028Z",
    "my_offer": null
  }
]
```

### Предложение исполнителя

```bash
curl -X POST '{API}/v1/services/1b23b7df-bffb-429d-ab04-12d18b941d09/offers' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"price": 900000, "eta_min": 20, "comment": "Буду через 20 минут"}'
```

Ответ `201`:

```json
{
  "id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
  "service_id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
  "mechanic": {
    "id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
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
  "created_at": "2026-12-11T09:58:14.338352Z"
}
```

### Явный выбор исполнителя заказчиком

```bash
curl -X POST '{API}/v1/services/1b23b7df-bffb-429d-ab04-12d18b941d09/pick' \
  -H 'Authorization: Bearer $TOKEN_RIDER' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939"}'
```

Ответ `200`:

```json
{
  "id": "197016d4-8637-4899-a887-e1a01cb156bc",
  "number": "SOS-45001",
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
  "created_at": "2026-12-11T09:58:14.256028Z",
  "services": [
    {
      "id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
      "sos_id": "197016d4-8637-4899-a887-e1a01cb156bc",
      "code": "S1",
      "kind": "mobile",
      "status": "assigned",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T09:58:14.256028Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
        "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
        "executor_name": "Askar Nurlanov",
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
        "created_at": "2026-12-11T09:58:14.372335Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
      },
      "history": [
        {
          "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
          "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
          "executor_name": "Askar Nurlanov",
          "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
          "created_at": "2026-12-11T09:58:14.372335Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
        }
      ],
      "offers": [
        {
          "id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
          "service_id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
          "mechanic": {
            "id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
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
          "created_at": "2026-12-11T09:58:14.338352Z"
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
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {
        "services": [
          "mobile"
        ]
      },
      "at": "2026-12-11T09:58:14.256028Z"
    },
    {
      "kind": "offer",
      "from_status": null,
      "to_status": null,
      "actor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
      "data": {
        "price": 900000,
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939"
      },
      "at": "2026-12-11T09:58:14.338352Z"
    },
    "…"
  ]
}
```

### Недопустимый переход (ремонт до сметы)

```bash
curl -X POST '{API}/v1/services/1b23b7df-bffb-429d-ab04-12d18b941d09/actions' \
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
curl -X POST '{API}/v1/services/1b23b7df-bffb-429d-ab04-12d18b941d09/actions' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"action": "depart"}'
```

Ответ `200`:

```json
{
  "id": "197016d4-8637-4899-a887-e1a01cb156bc",
  "number": "SOS-45001",
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
  "created_at": "2026-12-11T09:58:14.256028Z",
  "services": [
    {
      "id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
      "sos_id": "197016d4-8637-4899-a887-e1a01cb156bc",
      "code": "S1",
      "kind": "mobile",
      "status": "on_way",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T09:58:14.256028Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
        "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
        "executor_name": "Askar Nurlanov",
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
        "created_at": "2026-12-11T09:58:14.372335Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
      },
      "history": [
        {
          "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
          "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
          "executor_name": "Askar Nurlanov",
          "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
          "created_at": "2026-12-11T09:58:14.372335Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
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
      "actor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
      "data": {
        "price": 900000,
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939"
      },
      "at": "2026-12-11T09:58:14.338352Z"
    },
    {
      "kind": "status",
      "from_status": "searching",
      "to_status": "offers",
      "actor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
      "data": {},
      "at": "2026-12-11T09:58:14.338352Z"
    },
    "…"
  ]
}
```

### Исполнитель на месте

```bash
curl -X POST '{API}/v1/services/1b23b7df-bffb-429d-ab04-12d18b941d09/actions' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"action": "arrive"}'
```

Ответ `200`:

```json
{
  "id": "197016d4-8637-4899-a887-e1a01cb156bc",
  "number": "SOS-45001",
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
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
  "created_at": "2026-12-11T09:58:14.256028Z",
  "services": [
    {
      "id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
      "sos_id": "197016d4-8637-4899-a887-e1a01cb156bc",
      "code": "S1",
      "kind": "mobile",
      "status": "arrived",
      "dest_service_id": null,
      "radius_km": 30,
      "created_at": "2026-12-11T09:58:14.256028Z",
      "cancelled_at": null,
      "assignment": {
        "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
        "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
        "executor_name": "Askar Nurlanov",
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
        "created_at": "2026-12-11T09:58:14.372335Z",
        "ended_at": null,
        "end_reason": null,
        "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
      },
      "history": [
        {
          "id": "dd8d441e-4b1c-4f18-9b0a-eaa33f22577d",
          "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
          "executor_name": "Askar Nurlanov",
          "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
          "created_at": "2026-12-11T09:58:14.372335Z",
          "ended_at": null,
          "end_reason": null,
          "deal_id": "9d058521-9eeb-404a-a484-6f618495d335"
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
      "actor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
      "data": {
        "price": 900000,
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939"
      },
      "at": "2026-12-11T09:58:14.338352Z"
    },
    {
      "kind": "status",
      "from_status": "searching",
      "to_status": "offers",
      "actor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
      "data": {},
      "at": "2026-12-11T09:58:14.338352Z"
    },
    "…"
  ]
}
```

### Смета, версия 1

```bash
curl -X POST '{API}/v1/deals/9d058521-9eeb-404a-a484-6f618495d335/estimates' \
  -H 'Authorization: Bearer $TOKEN_ASKAR' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"lines": [{"kind": "work", "title": "Диагностика", "qty": 1, "unit_price": 500000}, {"kind": "part", "title": "Цепь", "qty": 1, "unit_price": 1250000}]}'
```

Ответ `201`:

```json
{
  "id": "9d058521-9eeb-404a-a484-6f618495d335",
  "type": "sos_service",
  "status": "estimate",
  "service_id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
  "quote_request_id": null,
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
  "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
  "currency": "KZT",
  "archived_at": null,
  "archive_reason": null,
  "estimates": [
    {
      "id": "a3e7273d-73f2-4bbf-8d08-658660ee2d3b",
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
      "created_at": "2026-12-11T09:58:14.525864Z",
      "approved_at": null
    }
  ],
  "work_order": null,
  "events": [
    {
      "kind": "picked",
      "from_status": null,
      "to_status": null,
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
        "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5"
      },
      "at": "2026-12-11T09:58:14.372335Z"
    },
    {
      "kind": "status",
      "from_status": "offers",
      "to_status": "assigned",
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {},
      "at": "2026-12-11T09:58:14.372335Z"
    },
    "…"
  ]
}
```

### Согласование сметы и заказ-наряд

```bash
curl -X POST '{API}/v1/deals/9d058521-9eeb-404a-a484-6f618495d335/approve' \
  -H 'Authorization: Bearer $TOKEN_RIDER' \
  -H 'Idempotency-Key: <uuid>' \
  -H 'Content-Type: application/json' -d '{"version": 1}'
```

Ответ `200`:

```json
{
  "id": "9d058521-9eeb-404a-a484-6f618495d335",
  "type": "sos_service",
  "status": "approved",
  "service_id": "1b23b7df-bffb-429d-ab04-12d18b941d09",
  "quote_request_id": null,
  "requester_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
  "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5",
  "currency": "KZT",
  "archived_at": null,
  "archive_reason": null,
  "estimates": [
    {
      "id": "a3e7273d-73f2-4bbf-8d08-658660ee2d3b",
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
      "created_at": "2026-12-11T09:58:14.525864Z",
      "approved_at": "2026-12-11T09:58:14.570606Z"
    }
  ],
  "work_order": {
    "id": "c4fc4eb0-9f18-41a3-a18a-a028dd5ba8b0",
    "number": "WO-45001-S1",
    "base_version": 1,
    "created_at": "2026-12-11T09:58:14.567289Z"
  },
  "events": [
    {
      "kind": "picked",
      "from_status": null,
      "to_status": null,
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {
        "offer_id": "e4c5d87c-644a-4bc0-9611-9e2cf8127939",
        "executor_id": "3c921009-9f2a-407b-9b4f-1cf8ddcb77e5"
      },
      "at": "2026-12-11T09:58:14.372335Z"
    },
    {
      "kind": "status",
      "from_status": "offers",
      "to_status": "assigned",
      "actor_id": "c39de4b5-60ae-4940-b936-3a1fbc347c0c",
      "data": {},
      "at": "2026-12-11T09:58:14.372335Z"
    },
    "…"
  ]
}
```

### Чужая сделка недоступна

```bash
curl -X GET '{API}/v1/deals/3c13e30c-8ff9-49f5-b332-599246931b15' \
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
