from datetime import datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

CLINIC_TZ = ZoneInfo("America/Santiago")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://noshow:noshow@localhost:5433/noshow"
    # Fixed "now" so the challenge data (reference date 16-12-2026 12:00) stays meaningful.
    # When unset the real clock is used.
    app_now: datetime | None = None
    demo_mode: bool = False
    # Browser origins allowed to call the API (the Vite dev server by default).
    cors_origins: list[str] = ["http://localhost:5173"]

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Hosted Postgres (Neon, Vercel) hands out plain postgres:// URLs; the app ships psycopg 3.
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value.removeprefix(prefix)
        return value

    @field_validator("app_now")
    @classmethod
    def require_timezone(cls, value: datetime | None) -> datetime | None:
        # Every rule compares against timezone-aware timestamps from the database.
        if value is not None and value.tzinfo is None:
            raise ValueError("APP_NOW must include a UTC offset, e.g. 2026-12-16T12:00:00-03:00")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
