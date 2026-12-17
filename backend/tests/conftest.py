import json
import os
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from noshow_api.config import CLINIC_TZ
from noshow_api.seed import SEED_DIR, load_seed

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://noshow:noshow@localhost:5433/noshow_test"
)


def at(value: str) -> datetime:
    """Local clinic time, e.g. at("2026-12-17 09:00")."""
    return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=CLINIC_TZ)


@pytest.fixture(scope="session")
def acceptance() -> dict[str, Any]:
    with (SEED_DIR / "ejemplos_aceptacion.json").open(encoding="utf-8") as f:
        data: dict[str, Any] = json.load(f)
    return data


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    command.downgrade(config, "base")
    command.upgrade(config, "head")

    engine = create_engine(TEST_DATABASE_URL)
    with Session(engine) as session, session.begin():
        load_seed(session)
    yield engine
    engine.dispose()


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    """Each test runs inside a transaction that is rolled back, over the seeded data."""
    with engine.connect() as connection:
        transaction = connection.begin()
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            session.close()
            transaction.rollback()
