"""Application configuration.

Reads from environment variables with sensible defaults for local development.
All settings are validated at startup via pydantic-settings.
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # ── Application ──────────────────────────────────────────────
    app_name: str = "M&A Merger Arb Dashboard"
    app_version: str = "2.0.0"
    debug: bool = False

    # ── Mode ─────────────────────────────────────────────────────
    # Set TEST_MODE=true to use a local SQLite file instead of MariaDB.
    # Useful for local development/testing without a database server.
    test_mode: bool = True

    # ── Database (MariaDB — used when test_mode=false) ───────────
    db_host: str = "localhost"
    db_port: int = 3306
    db_user: str = "ma_dashboard"
    db_password: str = "changeme"
    db_name: str = "ma_dashboard"
    db_pool_size: int = 5
    db_max_overflow: int = 10
    db_pool_recycle: int = 3600
    db_echo: bool = False

    # ── SQLite (used when test_mode=true) ────────────────────────
    sqlite_path: str = "ma_dashboard_test.db"

    # ── File storage ─────────────────────────────────────────────
    upload_dir: Path = Path("uploads")

    # ── CORS ─────────────────────────────────────────────────────
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    @property
    def database_url(self) -> str:
        """Return the appropriate connection string based on mode."""
        if self.test_mode:
            return f"sqlite:///{self.sqlite_path}"
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
            f"?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings (singleton)."""
    return Settings()
