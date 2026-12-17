from datetime import datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict

CLINIC_TZ = ZoneInfo("America/Santiago")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://noshow:noshow@localhost:5433/noshow"
    # Fixed "now" so the challenge data (reference date 16-12-2026 12:00) stays meaningful.
    # When unset the real clock is used.
    app_now: datetime | None = None
    demo_mode: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
