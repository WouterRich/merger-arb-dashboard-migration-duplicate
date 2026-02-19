"""Centralized logging configuration.

Usage anywhere in the backend:

    from app.core.logging import logger

    logger.info("Deal %d created", deal_id)
    logger.debug("Spread calc input: %s", terms)
    logger.warning("No prices found for deal %d", deal_id)
    logger.error("Database connection failed", exc_info=True)

The logger is configured once at import time. Swap out the handler or
formatter here to integrate with an external logging system later.
"""

import logging
import sys


def _configure_logger() -> logging.Logger:
    """Create and configure the application logger."""
    app_logger = logging.getLogger("ma_dashboard")

    # Prevent duplicate handlers on reimport
    if app_logger.handlers:
        return app_logger

    app_logger.setLevel(logging.DEBUG)

    # Console handler — streams to stderr for container compatibility
    console_handler = logging.StreamHandler(sys.stderr)
    console_handler.setLevel(logging.DEBUG)

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s.%(funcName)s:%(lineno)d | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    console_handler.setFormatter(formatter)
    app_logger.addHandler(console_handler)

    # Prevent propagation to root logger (avoids duplicate uvicorn output)
    app_logger.propagate = False

    return app_logger


logger = _configure_logger()
