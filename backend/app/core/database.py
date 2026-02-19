"""Database engine and session management.

Provides a centralized connection pool via SQLAlchemy/SQLModel.
All API routes obtain a session through the `get_session` dependency.
"""

from collections.abc import Generator

from sqlalchemy import event
from sqlmodel import Session, SQLModel, create_engine

from app.core.config import get_settings
from app.core.logging import logger

# ── Engine (singleton, created at module level) ──────────────────

_engine = None


def _get_engine():
    """Lazily create the SQLAlchemy engine with connection pooling."""
    global _engine
    if _engine is not None:
        return _engine

    settings = get_settings()

    if settings.test_mode:
        logger.info(
            "Creating SQLite engine (test mode): %s",
            settings.sqlite_path,
        )
        _engine = create_engine(
            settings.database_url,
            echo=settings.db_echo,
            connect_args={"check_same_thread": False},
        )
    else:
        logger.info(
            "Creating MariaDB engine: host=%s, db=%s, pool_size=%d, max_overflow=%d",
            settings.db_host,
            settings.db_name,
            settings.db_pool_size,
            settings.db_max_overflow,
        )
        _engine = create_engine(
            settings.database_url,
            echo=settings.db_echo,
            pool_size=settings.db_pool_size,
            max_overflow=settings.db_max_overflow,
            pool_recycle=settings.db_pool_recycle,
            pool_pre_ping=True,
        )

        # Log pool checkout events at DEBUG level
        @event.listens_for(_engine, "checkout")
        def _on_checkout(dbapi_conn, connection_record, connection_proxy):
            logger.debug("Connection checked out from pool")

    return _engine


def create_db_and_tables() -> None:
    """Create all tables defined via SQLModel metadata.

    Called once at application startup. MariaDB will ignore tables
    that already exist (CREATE TABLE IF NOT EXISTS).
    """
    engine = _get_engine()
    logger.info("Creating database tables (if not exists)")
    SQLModel.metadata.create_all(engine)
    logger.info("Database tables ready")


def get_session() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a database session.

    The session is automatically closed after the request completes.
    Routes should use this via `Depends(get_session)`.
    """
    engine = _get_engine()
    with Session(engine) as session:
        yield session
