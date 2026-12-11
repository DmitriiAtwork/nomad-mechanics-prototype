"""Подключение к PostgreSQL и сессии SQLAlchemy."""
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


_engine = None
_Session: sessionmaker | None = None


def configure(url: str | None = None):
    """(Пере)создаёт движок; тесты передают адрес тестовой базы."""
    global _engine, _Session
    if _engine is not None:
        _engine.dispose()
    # время в ответах — UTC независимо от часового пояса сервера БД
    _engine = create_engine(url or get_settings().database_url, pool_pre_ping=True, future=True,
                            connect_args={'options': '-c timezone=UTC'})
    _Session = sessionmaker(bind=_engine, expire_on_commit=False, future=True)
    return _engine


def engine():
    if _engine is None:
        configure()
    return _engine


def new_session() -> Session:
    if _Session is None:
        configure()
    return _Session()


def get_session() -> Iterator[Session]:
    if _Session is None:
        configure()
    s = _Session()
    try:
        yield s
    finally:
        s.close()
