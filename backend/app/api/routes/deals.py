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

router = APIRouter(prefix="/deals", tags=["deals"])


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
    """Create a new deal."""
    deal = Deal(**payload.model_dump())
    session.add(deal)
    session.commit()
    session.refresh(deal)

    logger.info(
        "Created deal %d: %s (%s)",
        deal.id,
        deal.target_company,
        deal.target_ticker,
    )
    return DealResponse.model_validate(deal)


@router.patch("/{deal_id}", response_model=DealResponse)
def update_deal(
    deal_id: int,
    payload: DealUpdate,
    session: Session = Depends(get_session),
) -> DealResponse:
    """Partially update a deal. Only provided fields are changed."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    update_data = payload.model_dump(exclude_unset=True)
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
