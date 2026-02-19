"""Regulatory filings API — CRUD for antitrust/regulatory review tracking."""

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    RegulatoryFilingCreate,
    RegulatoryFilingResponse,
    RegulatoryFilingUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.deal import Deal
from app.models.regulatory_filing import RegulatoryFiling

router = APIRouter(prefix="/regulatory", tags=["regulatory"])


@router.get("", response_model=list[RegulatoryFilingResponse])
def list_regulatory_filings(
    deal_id: int | None = Query(None),
    status: str | None = Query(None),
    session: Session = Depends(get_session),
) -> list[RegulatoryFilingResponse]:
    """List regulatory filings, optionally filtered by deal and/or status."""
    query = (
        select(RegulatoryFiling, Deal)
        .join(Deal, Deal.id == RegulatoryFiling.deal_id)
        .order_by(col(RegulatoryFiling.statutory_deadline))
    )
    if deal_id:
        query = query.where(RegulatoryFiling.deal_id == deal_id)
    if status:
        query = query.where(RegulatoryFiling.status == status)

    results = session.exec(query).all()

    filings = []
    for filing, deal in results:
        resp = RegulatoryFilingResponse.model_validate(filing)
        resp.target_ticker = deal.target_ticker
        resp.target_company = deal.target_company
        filings.append(resp)

    logger.debug("Listed %d regulatory filings", len(filings))
    return filings


@router.post("", response_model=RegulatoryFilingResponse, status_code=201)
def create_regulatory_filing(
    payload: RegulatoryFilingCreate,
    session: Session = Depends(get_session),
) -> RegulatoryFilingResponse:
    """Create a regulatory filing."""
    deal = session.get(Deal, payload.deal_id)
    if not deal:
        raise NotFoundError("Deal", payload.deal_id)

    filing = RegulatoryFiling(**payload.model_dump())
    session.add(filing)
    session.commit()
    session.refresh(filing)

    logger.info(
        "Created regulatory filing %d for deal %d: %s/%s",
        filing.id, payload.deal_id, filing.jurisdiction, filing.authority,
    )
    return RegulatoryFilingResponse.model_validate(filing)


@router.patch("/{filing_id}", response_model=RegulatoryFilingResponse)
def update_regulatory_filing(
    filing_id: int,
    payload: RegulatoryFilingUpdate,
    session: Session = Depends(get_session),
) -> RegulatoryFilingResponse:
    """Update a regulatory filing."""
    filing = session.get(RegulatoryFiling, filing_id)
    if not filing:
        raise NotFoundError("RegulatoryFiling", filing_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(filing, field, value)

    session.add(filing)
    session.commit()
    session.refresh(filing)

    logger.info("Updated regulatory filing %d", filing_id)
    return RegulatoryFilingResponse.model_validate(filing)


@router.delete("/{filing_id}", status_code=204)
def delete_regulatory_filing(
    filing_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a regulatory filing."""
    filing = session.get(RegulatoryFiling, filing_id)
    if not filing:
        raise NotFoundError("RegulatoryFiling", filing_id)

    session.delete(filing)
    session.commit()
    logger.info("Deleted regulatory filing %d", filing_id)
