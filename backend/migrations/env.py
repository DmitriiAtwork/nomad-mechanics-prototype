"""Alembic: адрес базы берётся из DATABASE_URL (или -x url=...)."""
from alembic import context
from sqlalchemy import create_engine

from app import models  # noqa: F401 — регистрирует таблицы
from app.config import get_settings
from app.db import Base

target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to):
    # служебные таблицы PostGIS не наши
    return not (type_ == 'table' and name in ('spatial_ref_sys',))


def run():
    url = context.get_x_argument(as_dictionary=True).get('url') or get_settings().database_url
    eng = create_engine(url)
    with eng.connect() as conn:
        context.configure(connection=conn, target_metadata=target_metadata, include_object=include_object,
                          compare_type=True)
        with context.begin_transaction():
            context.run_migrations()


run()
