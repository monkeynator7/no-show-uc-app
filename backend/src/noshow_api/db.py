from collections.abc import Iterator

from sqlalchemy import create_engine, make_url
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from noshow_api.config import get_settings


def make_engine(url: str) -> Engine:
    # A PgBouncer endpoint in transaction mode (Neon's "-pooler" host) hands each transaction to
    # any server connection, so psycopg must not keep server-side prepared statements.
    pooled = "-pooler" in (make_url(url).host or "")
    return create_engine(
        url,
        pool_pre_ping=True,
        # Serverless databases close idle connections; recycle before they go stale.
        pool_recycle=300,
        connect_args={"prepare_threshold": None} if pooled else {},
    )


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    """One transaction per request: commit on success, roll back on any error."""
    with SessionLocal() as session:
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
