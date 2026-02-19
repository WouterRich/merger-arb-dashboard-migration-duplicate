"""Research items API — CRUD for documents, filings, and articles attached to deals."""

from fastapi import APIRouter, Depends, Query, UploadFile, File
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    ResearchItemCreate,
    ResearchItemResponse,
    ResearchItemUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.deal import Deal
from app.models.research_item import ResearchItem

router = APIRouter(prefix="/research", tags=["research"])


@router.get("/{deal_id}", response_model=list[ResearchItemResponse])
def list_research_items(
    deal_id: int,
    research_type: str | None = Query(None),
    session: Session = Depends(get_session),
) -> list[ResearchItemResponse]:
    """List research items for a deal, optionally filtered by type."""
    query = (
        select(ResearchItem)
        .where(ResearchItem.deal_id == deal_id)
        .order_by(col(ResearchItem.date_added).desc())
    )
    if research_type:
        query = query.where(ResearchItem.research_type == research_type)

    items = session.exec(query).all()
    logger.debug("Listed %d research items for deal %d", len(items), deal_id)
    return [ResearchItemResponse.model_validate(item) for item in items]


@router.post("/{deal_id}", response_model=ResearchItemResponse, status_code=201)
def create_research_item(
    deal_id: int,
    payload: ResearchItemCreate,
    session: Session = Depends(get_session),
) -> ResearchItemResponse:
    """Add a research item to a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    item = ResearchItem(deal_id=deal_id, **payload.model_dump())
    session.add(item)
    session.commit()
    session.refresh(item)

    logger.info("Created research item %d for deal %d: %s", item.id, deal_id, item.title)
    return ResearchItemResponse.model_validate(item)


@router.patch("/{item_id}", response_model=ResearchItemResponse)
def update_research_item(
    item_id: int,
    payload: ResearchItemUpdate,
    session: Session = Depends(get_session),
) -> ResearchItemResponse:
    """Update a research item."""
    item = session.get(ResearchItem, item_id)
    if not item:
        raise NotFoundError("ResearchItem", item_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)

    session.add(item)
    session.commit()
    session.refresh(item)

    logger.info("Updated research item %d", item_id)
    return ResearchItemResponse.model_validate(item)


@router.delete("/{item_id}", status_code=204)
def delete_research_item(
    item_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a research item."""
    item = session.get(ResearchItem, item_id)
    if not item:
        raise NotFoundError("ResearchItem", item_id)

    session.delete(item)
    session.commit()
    logger.info("Deleted research item %d", item_id)
