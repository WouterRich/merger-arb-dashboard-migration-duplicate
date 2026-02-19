"""FastAPI application factory.

Creates and configures the FastAPI app with all routes, middleware,
CORS settings, and startup/shutdown hooks.
"""

from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import create_db_and_tables
from app.core.exceptions import register_exception_handlers
from app.core.logging import logger


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan — runs on startup and shutdown."""
    settings = get_settings()

    logger.info(
        "Starting %s v%s (debug=%s)",
        settings.app_name,
        settings.app_version,
        settings.debug,
    )

    # Ensure upload directory exists
    settings.upload_dir.mkdir(parents=True, exist_ok=True)

    # Import all models so SQLModel discovers them, then create tables
    import app.models  # noqa: F401

    create_db_and_tables()

    # Seed default prompts if they don't exist yet
    from sqlmodel import Session

    from app.api.routes.analysis import seed_default_prompts
    from app.core.database import _get_engine

    with Session(_get_engine()) as session:
        seed_default_prompts(session)

    logger.info("Application ready")
    yield
    logger.info("Application shutting down")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
        redirect_slashes=False,
    )

    # ── CORS ─────────────────────────────────────────────────────
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Error handling ───────────────────────────────────────────
    register_exception_handlers(application)

    # ── Routes ───────────────────────────────────────────────────
    from app.api.routes.deals import router as deals_router
    from app.api.routes.spreads import router as spreads_router
    from app.api.routes.research import router as research_router
    from app.api.routes.calendar import router as calendar_router
    from app.api.routes.regulatory import router as regulatory_router
    from app.api.routes.analysis import router as analysis_router

    api_prefix = "/api/v1"
    application.include_router(deals_router, prefix=api_prefix)
    application.include_router(spreads_router, prefix=api_prefix)
    application.include_router(research_router, prefix=api_prefix)
    application.include_router(calendar_router, prefix=api_prefix)
    application.include_router(regulatory_router, prefix=api_prefix)
    application.include_router(analysis_router, prefix=api_prefix)

    @application.get("/health")
    def health_check() -> dict[str, str]:
        return {"status": "ok", "version": settings.app_version}

    return application
