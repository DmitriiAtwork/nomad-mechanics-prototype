"""Деньги: целые минимальные единицы (тиын) + код валюты. Формула K15 — только здесь."""
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import FeeSchedule


def money(amount: int, currency: str) -> dict:
    return {'amount': int(amount), 'currency': currency}


def _bp(amount: int, bp: int) -> int:
    # округление половины вверх до целого тиына
    return (amount * bp + 5000) // 10000


def fees(db: Session, country: str, at: datetime | None = None) -> FeeSchedule:
    q = select(FeeSchedule).where(FeeSchedule.country == country)
    if at is not None:
        q = q.where(FeeSchedule.valid_from <= at)
    return db.scalars(q.order_by(FeeSchedule.valid_from.desc())).first()


def breakdown(base: int, currency: str, fs: FeeSchedule) -> dict:
    """База услуги → сбор райдера, итог к оплате, комиссия, к выплате исполнителю."""
    rider_fee = _bp(base, fs.rider_fee_bp)
    commission = _bp(base, fs.commission_bp)
    return {
        'base': money(base, currency),
        'rider_fee': money(rider_fee, currency),
        'total_for_rider': money(base + rider_fee, currency),
        'commission': money(commission, currency),
        'payout': money(base - commission, currency),
        'rider_fee_bp': fs.rider_fee_bp,
        'commission_bp': fs.commission_bp,
    }
