"""Справочные значения. Хранятся в БД как текст с CHECK-ограничениями (новые значения — миграцией, без смены клиента)."""

ROLES = ('RIDER', 'MECHANIC')
LOCALES = ('ru', 'en', 'kk')

# R-VEH: класс и силовая установка — два независимых признака
VEHICLE_CLASSES = ('adventure_touring', 'dual_sport_enduro', 'motocross', 'naked', 'sport', 'cruiser',
                   'touring', 'scooter', 'classic', 'moped_other', 'unknown')
POWERTRAINS = ('ice', 'ev', 'hybrid', 'unknown')

# Виды услуг SOS (R-SOS-MKT): независимые услуги одной заявки
SERVICE_KINDS = ('mobile', 'workshop', 'tow')

VERIFICATION = ('draft', 'review', 'approved', 'rejected')

SERVICE_STATUSES = ('waiting', 'searching', 'offers', 'assigned', 'on_way', 'arrived', 'picked_up', 'delivered',
                    'received', 'estimate', 'approved', 'in_work', 'done', 'confirmed', 'paid', 'cancelled')
OFFER_STATUSES = ('active', 'withdrawn', 'accepted', 'rejected')
ASSIGNMENT_END = ('replaced', 'cancelled')
DEAL_TYPES = ('sos_service', 'quote')
QUOTE_STATUSES = ('sent', 'quoted', 'estimate', 'approved', 'in_work', 'done', 'confirmed', 'withdrawn')
ESTIMATE_LINE_KINDS = ('work', 'part')


def check(col: str, values: tuple[str, ...]) -> str:
    return f"{col} IN ({', '.join(repr(v) for v in values)})"
