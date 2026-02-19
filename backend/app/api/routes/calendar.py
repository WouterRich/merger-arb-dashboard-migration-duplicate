"""Calendar events API — CRUD for deal timeline events."""

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    CalendarEventCreate,
    CalendarEventResponse,
    CalendarEventUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.calendar_event import CalendarEvent
from app.models.deal import Deal

router = APIRouter(prefix="/calendar", tags=["calendar"])


@router.get("", response_model=list[CalendarEventResponse])
def list_calendar_events(
    deal_id: int | None = Query(None),
    event_type: str | None = Query(None),
    session: Session = Depends(get_session),
) -> list[CalendarEventResponse]:
    """List calendar events, optionally filtered by deal and/or type."""
    query = (
        select(CalendarEvent, Deal)
        .join(Deal, Deal.id == CalendarEvent.deal_id)
        .order_by(col(CalendarEvent.event_date))
    )
    if deal_id:
        query = query.where(CalendarEvent.deal_id == deal_id)
    if event_type:
        query = query.where(CalendarEvent.event_type == event_type)

    results = session.exec(query).all()

    events = []
    for event, deal in results:
        resp = CalendarEventResponse.model_validate(event)
        resp.target_ticker = deal.target_ticker
        resp.target_company = deal.target_company
        events.append(resp)

    logger.debug("Listed %d calendar events", len(events))
    return events


@router.post("", response_model=CalendarEventResponse, status_code=201)
def create_calendar_event(
    payload: CalendarEventCreate,
    session: Session = Depends(get_session),
) -> CalendarEventResponse:
    """Create a calendar event."""
    deal = session.get(Deal, payload.deal_id)
    if not deal:
        raise NotFoundError("Deal", payload.deal_id)

    event = CalendarEvent(**payload.model_dump())
    session.add(event)
    session.commit()
    session.refresh(event)

    logger.info("Created calendar event %d for deal %d: %s", event.id, payload.deal_id, event.event_title)
    return CalendarEventResponse.model_validate(event)


@router.patch("/{event_id}", response_model=CalendarEventResponse)
def update_calendar_event(
    event_id: int,
    payload: CalendarEventUpdate,
    session: Session = Depends(get_session),
) -> CalendarEventResponse:
    """Update a calendar event."""
    event = session.get(CalendarEvent, event_id)
    if not event:
        raise NotFoundError("CalendarEvent", event_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(event, field, value)

    session.add(event)
    session.commit()
    session.refresh(event)

    logger.info("Updated calendar event %d", event_id)
    return CalendarEventResponse.model_validate(event)


@router.delete("/{event_id}", status_code=204)
def delete_calendar_event(
    event_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a calendar event."""
    event = session.get(CalendarEvent, event_id)
    if not event:
        raise NotFoundError("CalendarEvent", event_id)

    session.delete(event)
    session.commit()
    logger.info("Deleted calendar event %d", event_id)
