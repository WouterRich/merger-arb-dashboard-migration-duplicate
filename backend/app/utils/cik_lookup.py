"""CIK Lookup — Converts Bloomberg ticker to SEC CIK number.

Bloomberg ticker format: "PEN US Equity", "CTRA US Equity"
We extract the stock symbol (e.g. "PEN") and look up the CIK.

Only US Equity tickers have CIK values — non-US tickers (e.g.
"VOD LN Equity") are skipped since they don't file with the SEC.

Uses requests for proper gzip decompression of SEC responses.
"""

import gzip
import json
from dataclasses import dataclass

import requests

from app.core.logging import logger

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

SEC_USER_AGENT = "MA-Research-Dashboard/2.0 (research-tool; contact@example.com)"

_CIK_CACHE: dict[str, str] = {}


# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class CIKResult:
    """Result of a CIK lookup."""

    cik: str | None
    ticker: str
    message: str | None = None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def extract_stock_ticker(bloomberg_ticker: str) -> str:
    """Extract the stock symbol from a Bloomberg-style ticker.

    "PEN US Equity"  → "PEN"
    "CTRA US Equity" → "CTRA"
    "VOD LN Equity"  → "VOD"
    "EA"             → "EA"
    """
    if not bloomberg_ticker:
        return ""
    parts = bloomberg_ticker.strip().upper().split()
    return parts[0] if parts else ""


def is_us_equity(bloomberg_ticker: str) -> bool:
    """Check if a Bloomberg ticker is a US Equity (has SEC filings)."""
    if not bloomberg_ticker:
        return False
    upper = bloomberg_ticker.strip().upper()
    # Matches "XXX US Equity" or "XXX US" or just a bare ticker (assume US)
    if " US EQUITY" in upper or upper.endswith(" US"):
        return True
    # Bare ticker without region → assume US for backward compat
    if " " not in upper:
        return True
    return False


def parse_exchange_code(bloomberg_ticker: str) -> str | None:
    """Extract exchange code from Bloomberg-style ticker.

    "PEN US Equity" → "US"
    "ASML NA Equity" → "NA"
    "VOD LN Equity" → "LN"
    """
    if not bloomberg_ticker:
        return None
    parts = bloomberg_ticker.strip().upper().split()
    if len(parts) >= 2:
        candidate = parts[-1] if parts[-1] != "EQUITY" else (
            parts[-2] if len(parts) > 2 else parts[-1]
        )
        if candidate == "EQUITY" and len(parts) >= 3:
            candidate = parts[-2]
        if candidate and len(candidate) <= 4 and candidate.isalpha():
            return candidate
    return None


def format_cik(cik: str) -> str:
    """Ensure CIK is zero-padded to 10 digits."""
    if not cik:
        return ""
    return str(cik).strip().zfill(10)


def lookup_cik(bloomberg_ticker: str) -> str | None:
    """Look up CIK for a Bloomberg ticker.

    Only works for US Equity tickers since only US companies file with SEC.
    Returns zero-padded 10-digit CIK string, or None.
    """
    if not bloomberg_ticker:
        return None

    if not is_us_equity(bloomberg_ticker):
        logger.debug("Non-US ticker %s, skipping CIK lookup", bloomberg_ticker)
        return None

    stock_ticker = extract_stock_ticker(bloomberg_ticker)
    if not stock_ticker:
        return None

    # Check cache
    if stock_ticker in _CIK_CACHE:
        logger.debug("CIK cache hit for %s: %s", stock_ticker, _CIK_CACHE[stock_ticker])
        return _CIK_CACHE[stock_ticker]

    # Fetch SEC company tickers JSON
    try:
        logger.info("Looking up CIK for ticker %s from SEC EDGAR", stock_ticker)
        resp = requests.get(
            "https://www.sec.gov/files/company_tickers.json",
            headers={
                "User-Agent": SEC_USER_AGENT,
                "Accept-Encoding": "gzip, deflate",
                "Host": "www.sec.gov",
            },
            timeout=10,
        )
        resp.raise_for_status()

        # Handle gzip manually (SEC sometimes sends gzip without header)
        raw = resp.content
        if len(raw) >= 2 and raw[0] == 0x1F and raw[1] == 0x8B:
            raw = gzip.decompress(raw)

        data: dict = json.loads(raw.decode("utf-8"))

        for entry in data.values():
            if entry.get("ticker", "").upper() == stock_ticker:
                cik = str(entry["cik_str"]).zfill(10)
                _CIK_CACHE[stock_ticker] = cik
                logger.info("CIK resolved: %s → %s", stock_ticker, cik)
                return cik

        logger.warning("CIK not found for ticker %s", stock_ticker)
        return None

    except Exception as e:
        logger.error("CIK lookup failed for %s: %s", stock_ticker, e)
        return _CIK_CACHE.get(stock_ticker)


def resolve_cik(bloomberg_ticker: str) -> CIKResult:
    """High-level CIK resolution returning a typed result.

    Returns CIKResult with cik, ticker, and optional message.
    """
    stock = extract_stock_ticker(bloomberg_ticker)

    if not is_us_equity(bloomberg_ticker):
        return CIKResult(
            cik=None,
            ticker=stock,
            message="Non-US ticker — no SEC filings available.",
        )

    cik = lookup_cik(bloomberg_ticker)
    if cik:
        return CIKResult(cik=cik, ticker=stock)

    return CIKResult(
        cik=None,
        ticker=stock,
        message=f"CIK not found for {stock}",
    )
