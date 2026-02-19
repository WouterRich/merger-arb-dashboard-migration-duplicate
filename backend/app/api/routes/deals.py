"""Deals API — CRUD endpoints for M&A deal records."""

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, col, select

from app.api.schemas.deal import (
    DealCreate,
    DealListResponse,
    DealResponse,
    DealUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.deal import Deal
from app.utils.cik_lookup import format_cik, is_us_equity, lookup_cik

router = APIRouter(prefix="/deals", tags=["deals"])


def _auto_resolve_cik(
    data: dict,
    ticker_key: str,
    cik_key: str,
) -> None:
    """Auto-lookup CIK from Bloomberg ticker if not already provided.

    Mutates `data` in-place, setting `cik_key` if a CIK is found.
    Only looks up US Equity tickers.
    """
    ticker = data.get(ticker_key, "") or ""
    existing_cik = data.get(cik_key, "") or ""

    if existing_cik or not ticker:
        return

    if not is_us_equity(ticker):
        return

    cik = lookup_cik(ticker)
    if cik:
        data[cik_key] = format_cik(cik)
        logger.info("Auto-resolved CIK for %s: %s", ticker, data[cik_key])


@router.get("", response_model=DealListResponse)
def list_deals(
    status: str | None = Query(None, description="Filter by deal status"),
    region: str | None = Query(None, description="Filter by region"),
    session: Session = Depends(get_session),
) -> DealListResponse:
    """List all deals, optionally filtered by status and/or region."""
    query = select(Deal)

    if status:
        query = query.where(Deal.status == status)
    if region:
        query = query.where(Deal.region == region)

    query = query.order_by(col(Deal.target_ticker))
    deals = session.exec(query).all()

    logger.info("Listed %d deals (status=%s, region=%s)", len(deals), status, region)
    return DealListResponse(
        items=[DealResponse.model_validate(d) for d in deals],
        total=len(deals),
    )


@router.get("/{deal_id}", response_model=DealResponse)
def get_deal(
    deal_id: int,
    session: Session = Depends(get_session),
) -> DealResponse:
    """Get a single deal by ID."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    logger.debug("Retrieved deal %d: %s", deal_id, deal.target_company)
    return DealResponse.model_validate(deal)


@router.post("", response_model=DealResponse, status_code=201)
def create_deal(
    payload: DealCreate,
    session: Session = Depends(get_session),
) -> DealResponse:
    """Create a new deal. Auto-resolves CIK from Bloomberg tickers."""
    data = payload.model_dump()

    # Auto-lookup CIK for target ticker
    _auto_resolve_cik(data, "target_ticker", "target_cik")
    # Auto-lookup CIK for acquirer ticker
    _auto_resolve_cik(data, "acquirer_ticker", "acquirer_cik")

    deal = Deal(**data)
    session.add(deal)
    session.commit()
    session.refresh(deal)

    logger.info(
        "Created deal %d: %s (%s) [target_cik=%s, acquirer_cik=%s]",
        deal.id,
        deal.target_company,
        deal.target_ticker,
        deal.target_cik or "none",
        deal.acquirer_cik or "none",
    )
    return DealResponse.model_validate(deal)


@router.patch("/{deal_id}", response_model=DealResponse)
def update_deal(
    deal_id: int,
    payload: DealUpdate,
    session: Session = Depends(get_session),
) -> DealResponse:
    """Partially update a deal. Auto-resolves CIK when ticker changes."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    update_data = payload.model_dump(exclude_unset=True)

    # Auto-lookup CIK if ticker changed and no CIK provided
    if "target_ticker" in update_data and "target_cik" not in update_data:
        _auto_resolve_cik(update_data, "target_ticker", "target_cik")
    if "acquirer_ticker" in update_data and "acquirer_cik" not in update_data:
        _auto_resolve_cik(update_data, "acquirer_ticker", "acquirer_cik")

    for field, value in update_data.items():
        setattr(deal, field, value)

    session.add(deal)
    session.commit()
    session.refresh(deal)

    logger.info("Updated deal %d: fields=%s", deal_id, list(update_data.keys()))
    return DealResponse.model_validate(deal)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(
    deal_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a deal and all related records (cascade)."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    session.delete(deal)
    session.commit()

    logger.info("Deleted deal %d: %s", deal_id, deal.target_company)
