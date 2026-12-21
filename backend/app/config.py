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
    # #30 P-B: хранилище скриншотов — local (папка club_dir) или s3 (закрытый бакет; ключи API — только к нему)
    club_storage: str = 'local'
    s3_endpoint: str = ''
    s3_region: str = 'us-east-1'
    s3_addressing: str = 'path'
    s3_screens_bucket: str = ''
    s3_screens_key_id: str = ''
    s3_screens_secret: str = ''
    # #30: бэкап — свои ключи (чтение бакета скриншотов + запись бакета бэкапов); у API этих ключей нет
    backup_s3_bucket: str = ''
    backup_s3_key_id: str = ''
    backup_s3_secret: str = ''
    backup_keep: int = 7
    backup_status_file: str = 'backup-status.json'
    s3_quota_bytes: int = 50 * 1024**3
    # #24 (B-024): ошибок ввода кода приглашения на аккаунт за час
    club_join_fail_limit: int = 10

    @property
    def beta(self) -> bool:
        """Удалённая закрытая бета (#30): без тестового входа и синтетики; коды входа выдаёт владелец (app.ops)."""
        return self.app_env == 'beta'

    @property
    def test_contour(self) -> bool:
        """Тестовый контур (код входа без SMS, решение по верификации) — только local/test."""
        return self.app_env in ('local', 'test')


@lru_cache
def get_settings() -> Settings:
    return Settings()
