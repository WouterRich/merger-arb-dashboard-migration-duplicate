"""Centralized error handling.

Defines application-specific exceptions and a FastAPI exception handler
that converts them into consistent JSON error responses. This avoids
scattering try-except blocks throughout route handlers.

Low-level functions should raise these exceptions; the middleware resolves
them into HTTP responses centrally.
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.logging import logger


# ── Application exceptions ───────────────────────────────────────


class AppError(Exception):
    """Base exception for all application errors."""

    def __init__(self, message: str, status_code: int = 500) -> None:
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class NotFoundError(AppError):
    """Raised when a requested resource does not exist."""

    def __init__(self, resource: str, identifier: int | str) -> None:
        super().__init__(
            message=f"{resource} with id={identifier} not found",
            status_code=404,
        )


class ValidationError(AppError):
    """Raised when input data fails business-logic validation."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=422)


class ConflictError(AppError):
    """Raised on duplicate or conflicting data."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=409)


# ── Exception handler registration ──────────────────────────────


def register_exception_handlers(app: FastAPI) -> None:
    """Attach centralized exception handlers to the FastAPI app."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        logger.warning("AppError [%d]: %s", exc.status_code, exc.message)
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message},
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        logger.error("Unhandled exception: %s", exc, exc_info=True)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected error occurred."},
        )
