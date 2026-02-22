"""Calendar events API — CRUD for deal timeline events.

When a calendar event linked to a regulatory filing (source='regulatory')
is updated or deleted, the change propagates back to the filing to keep
both in sync.
"""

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
from app.models.regulatory_filing import RegulatoryFiling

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
    """Update a calendar event.

    If the event is linked to a regulatory filing (source='regulatory'),
    date changes propagate back to the filing's statutory_deadline.
    """
    event = session.get(CalendarEvent, event_id)
    if not event:
        raise NotFoundError("CalendarEvent", event_id)

    data = payload.model_dump(exclude_unset=True)
    date_changed = "event_date" in data and str(data["event_date"]) != str(event.event_date)

    for field, value in data.items():
        setattr(event, field, value)

    # ── Propagate date change back to linked regulatory filing ──
    if date_changed and event.source == "regulatory" and event.source_id:
        _sync_date_to_filing(session, event)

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
    """Delete a calendar event.

    If the event is linked to a regulatory filing, the filing's
    deadline is cleared (set to None) since the user explicitly
    removed the calendar entry.
    """
    event = session.get(CalendarEvent, event_id)
    if not event:
        raise NotFoundError("CalendarEvent", event_id)

    # If linked to a regulatory filing deadline, clear the deadline
    if event.source == "regulatory" and event.source_id:
        event_type = event.event_type or ""
        if "deadline" in event_type:
            filing = session.get(RegulatoryFiling, event.source_id)
            if filing:
                filing.statutory_deadline = None
                filing.deadline_is_manual = False
                session.add(filing)
                logger.info(
                    "Cleared deadline on regulatory filing %d (linked calendar event %d deleted)",
                    filing.id, event_id,
                )
        elif "decision" in event_type:
            filing = session.get(RegulatoryFiling, event.source_id)
            if filing:
                filing.decision_date = None
                session.add(filing)
                logger.info(
                    "Cleared decision_date on regulatory filing %d (linked calendar event %d deleted)",
                    filing.id, event_id,
                )

    session.delete(event)
    session.commit()
    logger.info("Deleted calendar event %d", event_id)


# ── Private helpers ─────────────────────────────────────────────────


def _sync_date_to_filing(session: Session, event: CalendarEvent) -> None:
    """Propagate a calendar event date change to its linked regulatory filing."""
    filing = session.get(RegulatoryFiling, event.source_id)
    if not filing:
        return

    event_type = event.event_type or ""

    if "deadline" in event_type:
        filing.statutory_deadline = event.event_date
        filing.deadline_is_manual = True  # User moved it manually
        session.add(filing)
        logger.info(
            "Propagated deadline change from calendar event %d → regulatory filing %d: %s",
            event.id, filing.id, event.event_date,
        )
    elif "decision" in event_type:
        filing.decision_date = event.event_date
        session.add(filing)
        logger.info(
            "Propagated decision date change from calendar event %d → regulatory filing %d: %s",
            event.id, filing.id, event.event_date,
        )
