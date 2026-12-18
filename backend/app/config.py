"""Настройки приложения из переменных окружения / .env."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

    app_env: str = 'local'
    database_url: str = 'postgresql+psycopg://nomad:nomad_local@127.0.0.1:5433/nomad'
    test_database_url: str = 'postgresql+psycopg://nomad:nomad_local@127.0.0.1:5433/nomad_test'
    jwt_secret: str = 'change-me-local-only-0123456789abcdef'
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    otp_attempts: int = 5
    otp_ttl_minutes: int = 5
    # маршруты (этап 18, R-ROUTE-2): OSRM-совместимый поставщик; пусто — маршрутизация не настроена
    router_url: str = ''
    router_name: str = 'osrm'
    router_attribution: str = 'Маршрут: OSRM · данные © участники OpenStreetMap'
    router_timeout_s: float = 8.0
    # #26: OSRM всегда «притягивает» точку к ближайшей дороге своих данных, даже за сотни километров. Если старт или
    # точка исполнителя дальше этого расстояния от дорог покрытия — 422 route_not_found (вне покрытия), а не ложный маршрут.
    router_max_snap_m: float = 1500.0
    # false (по умолчанию): старт маршрута — синтетическая точка, геопозиция устройства поставщику не передаётся.
    # Передача реальных координат стороннему поставщику — только по решению владельца.
    route_allow_device_origin: bool = False
    route_synthetic_origin_lat: float = 43.2380
    route_synthetic_origin_lon: float = 76.9450
    # офлайн-регионы (этап 18, #25): папка с собранными регионами (mobile/tools/offline/build_region.mjs)
    offline_dir: str = 'offline_data'
    # #23 Бета-клуб: закрытое хранилище скриншотов (папка на сервере, вне статики и вне репозитория)
    club_dir: str = 'club_data'
    club_max_bytes: int = 5 * 1024 * 1024
    club_invite_ttl_hours: int = 72

    @property
    def test_contour(self) -> bool:
        """Тестовый контур (код входа без SMS, решение по верификации) — только local/test."""
        return self.app_env in ('local', 'test')


@lru_cache
def get_settings() -> Settings:
    return Settings()
