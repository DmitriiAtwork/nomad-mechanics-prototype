"""Синтетические начальные данные (повторный запуск ничего не дублирует).

python -m app.seed  — загрузить в DATABASE_URL.
Телефоны +4477009000XX — из диапазона Ofcom, зарезервированного для вымышленных номеров (07700 900000–900999);
не принадлежат реальным людям и не похожи на номера Казахстана. Координаты — Алматы и окрестности.
"""
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import db as dbm
from .config import get_settings
from .logic import wkt
from .club import ensure_conversation
from .models import Account, ClubMember, MechanicProfile, RoleGrant, Vehicle

ALMATY = (43.2380, 76.9450)

PEOPLE = [
    # (ключ, телефон, имя, механик: (формат, классы, силовые, (lat, lon), радиус, цена от, тиын))
    ('ilya', '+447700900001', 'Ilya Sorokin', None),
    ('dana', '+447700900002', 'Dana K.', None),
    # #23 Бета-клуб: синтетический владелец клуба (управляет приглашениями и очередью) и посторонний без приглашения
    ('owner', '+447700900030', 'Владелец (тест)', None),
    ('outsider', '+447700900031', 'Посторонний (тест)', None),
    ('askar', '+447700900011', 'Askar Nurlanov',
     (['mobile'], [], ['ice', 'hybrid'], (43.2420, 76.9500), 30, 1_000_000, 'approved')),
    ('ruslan', '+447700900012', 'Ruslan B.',
     (['mobile'], ['adventure_touring', 'dual_sport_enduro', 'naked'], ['ice', 'ev', 'hybrid'],
      (43.2600, 76.9300), 25, 1_200_000, 'approved')),
    ('steppe', '+447700900013', 'Steppe Moto Works',
     (['workshop'], [], ['ice', 'ev', 'hybrid'], (43.2300, 76.9100), 40, 900_000, 'approved')),
    ('alatau', '+447700900014', 'Alatau Moto Tow',
     (['tow'], [], ['ice', 'ev', 'hybrid'], (43.2200, 76.9700), 60, 2_000_000, 'approved')),
    ('nurtow', '+447700900015', 'Nur Tow Service',
     (['tow'], [], ['ice', 'ev', 'hybrid'], (43.2500, 76.9900), 60, 1_800_000, 'approved')),
    ('marat', '+447700900016', 'Marat (на проверке)',
     (['mobile'], [], ['ice'], (43.2400, 76.9400), 20, None, 'review')),
    # этап 18 (#24): плотная группа мастерских — проверка кластеризации маркеров на карте
    ('garage1', '+447700900017', 'Test Garage North',
     (['workshop'], [], ['ice'], (43.2560, 76.9280), 30, 800_000, 'approved')),
    ('garage2', '+447700900018', 'Test Garage Bazaar',
     (['workshop'], ['naked', 'sport'], ['ice', 'ev'], (43.2575, 76.9310), 30, 700_000, 'approved')),
    ('garage3', '+447700900019', 'Test Garage Ring',
     (['workshop'], [], ['ice', 'hybrid'], (43.2548, 76.9322), 30, None, 'approved')),
    ('garage4', '+447700900020', 'Test Garage Depot',
     (['workshop'], [], ['ice'], (43.2590, 76.9265), 30, 950_000, 'approved')),
]

# этап 18 (#24): опубликованные точки/адреса (синтетические, Алматы). Ruslan B. и Nur Tow точку не публикуют —
# для проверки состояния «точка не опубликована».
PUBLIC = {
    'askar': ((43.2445, 76.9540), 'Точка встречи: парковка у ТЦ (синтетический адрес)'),
    'steppe': ((43.2300, 76.9100), 'ул. Тестовая, 18, бокс 3 (синтетический адрес)'),
    'alatau': ((43.2200, 76.9700), 'База эвакуатора: пр. Примерный, 7 (синтетический адрес)'),
    'garage1': ((43.2560, 76.9280), 'Тестовая ул., 1 (синтетический адрес)'),
    'garage2': ((43.2575, 76.9310), 'Тестовая ул., 2 (синтетический адрес)'),
    'garage3': ((43.2548, 76.9322), None),   # точка без адреса
    'garage4': ((43.2590, 76.9265), 'Тестовая ул., 4 (синтетический адрес)'),
}

VEHICLES = {
    'ilya': [dict(make='Honda', model='CRF1100L Africa Twin', year=2021, mileage_km=30500,
                  vclass='adventure_touring', powertrain='ice', vin='SYNTH0000000000A1', plate='000 AAA 02'),
             dict(make='Zero', model='SR/F', year=2023, mileage_km=8200, vclass='naked', powertrain='ev')],
    'dana': [dict(make='Самодельный', model='без документов', vclass='unknown', powertrain='unknown')],
}


def run(session: Session) -> dict[str, str]:
    ids = {}
    for key, phone, name, mech in PEOPLE:
        acc = session.scalars(select(Account).where(Account.phone == phone)).first()
        if acc is None:
            acc = Account(phone=phone, name=name)
            session.add(acc)
            session.flush()
            session.add(RoleGrant(account_id=acc.id, role='RIDER'))
            if mech:
                fmt, classes, power, (lat, lon), radius, price, ver = mech
                session.add(MechanicProfile(account_id=acc.id, display_name=name, formats=fmt, classes=classes,
                                            powertrains=power, base=wkt(lat, lon), radius_km=radius,
                                            available=ver == 'approved', verification=ver, price_from=price,
                                            about='Синтетический профиль для локальной проверки'))
                if ver == 'approved':
                    session.add(RoleGrant(account_id=acc.id, role='MECHANIC'))
            for v in VEHICLES.get(key, []):
                session.add(Vehicle(owner_id=acc.id, **v))
        if key in PUBLIC:
            session.flush()
            mp = session.get(MechanicProfile, acc.id)
            if mp is not None and mp.public_point is None:
                (plat, plon), addr = PUBLIC[key]
                mp.public_point, mp.public_address = wkt(plat, plon), addr
        ids[key] = str(acc.id)
    # #23: владелец клуба. Остальные входят только по приглашению владельца (POST /v1/club/invites)
    ensure_conversation(session)
    if session.get(ClubMember, ids['owner']) is None:
        session.add(ClubMember(account_id=ids['owner'], role='owner'))
    session.commit()
    return ids


def _guard():
    # #30: синтетические аккаунты не попадают на развёртываемый сервер
    if not get_settings().test_contour:
        raise SystemExit(f'seed: синтетические данные только при APP_ENV=local/test (сейчас {get_settings().app_env})')


if __name__ == '__main__':
    _guard()
    dbm.configure(sys.argv[1] if len(sys.argv) > 1 else None)
    with dbm.new_session() as s:
        for k, v in run(s).items():
            print(f'{k:8s} {v}')
