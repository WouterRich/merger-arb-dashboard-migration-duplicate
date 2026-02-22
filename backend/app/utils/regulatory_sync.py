"""Regulatory ↔ Calendar sync service.

Manages calendar events linked to regulatory filings via the
``source='regulatory'`` / ``source_id=filing.id`` fields on CalendarEvent.

Deduplication: before creating an event, the service queries for an
existing event with matching (source, source_id, event_type).  If found
it updates in place; if not found it creates.  On filing delete it
removes all linked events.
"""

from datetime import date

from sqlmodel import Session, select

from app.core.logging import logger
from app.models.calendar_event import CalendarEvent
from app.models.deal import Deal
from app.models.regulatory_filing import RegulatoryFiling


SOURCE_TAG = "regulatory"


def sync_filing_to_calendar(
    session: Session,
    filing: RegulatoryFiling,
    deal: Deal,
) -> list[CalendarEvent]:
    """Create or update calendar events for a regulatory filing.

    Produces up to two events:
    1. **Deadline event** — if statutory_deadline is set and filing is
       not completed.  Kept as historical (type ``regulatory_deadline_past``)
       when the filing reaches a terminal phase.
    2. **Decision event** — if decision_date is set on a completed filing.

    Returns the list of events that were created or updated.
    """
    ticker = deal.target_ticker or deal.target_company or f"Deal #{deal.id}"
    is_completed = filing.status == "completed"
    touched: list[CalendarEvent] = []

    # ── Deadline event ──────────────────────────────────────────
    if filing.statutory_deadline:
        if is_completed:
            event_type = "regulatory_deadline_past"
            title = f"[Historical] {ticker} — {filing.authority} Deadline"
        else:
            event_type = "regulatory_deadline"
            title = f"{ticker} — {filing.authority} {_phase_label(filing.phase)} Deadline"

        description = _build_deadline_description(filing)
        evt = _upsert_event(
            session=session,
            filing_id=filing.id,
            deal_id=filing.deal_id,
            event_type="regulatory_deadline",
            event_date=filing.statutory_deadline,
            event_title=title,
            description=description,
            final_type=event_type,
        )
        touched.append(evt)
    else:
        # No deadline — remove any stale deadline event
        _delete_events(session, filing.id, "regulatory_deadline")

    # ── Decision event ──────────────────────────────────────────
    if is_completed and filing.decision_date:
        title = f"{ticker} — {filing.authority} Decision: {_outcome_label(filing.outcome)}"
        evt = _upsert_event(
            session=session,
            filing_id=filing.id,
            deal_id=filing.deal_id,
            event_type="regulatory_decision",
            event_date=filing.decision_date,
            event_title=title,
            description=f"Outcome: {_outcome_label(filing.outcome)}",
            final_type="regulatory",
        )
        touched.append(evt)
    else:
        _delete_events(session, filing.id, "regulatory_decision")

    return touched


def delete_filing_events(session: Session, filing_id: int) -> int:
    """Delete ALL calendar events linked to a regulatory filing.

    Returns the number of events deleted.
    """
    stmt = select(CalendarEvent).where(
        CalendarEvent.source == SOURCE_TAG,
        CalendarEvent.source_id == filing_id,
    )
    events = session.exec(stmt).all()
    count = len(events)
    for evt in events:
        session.delete(evt)
    if count:
        logger.info(
            "Deleted %d calendar events for regulatory filing %d",
            count, filing_id,
        )
    return count


# ── Internal helpers ────────────────────────────────────────────────


def _upsert_event(
    session: Session,
    filing_id: int,
    deal_id: int,
    event_type: str,
    event_date: date,
    event_title: str,
    description: str,
    final_type: str,
) -> CalendarEvent:
    """Find-or-create a calendar event, updating it if it already exists.

    We search by (source, source_id, event_type) to find the existing
    event.  The ``event_type`` used for lookup is the *canonical* type
    (e.g. ``regulatory_deadline``), while ``final_type`` is what we
    actually set — this lets us transition ``regulatory_deadline`` →
    ``regulatory_deadline_past`` without creating a duplicate.
    """
    stmt = select(CalendarEvent).where(
        CalendarEvent.source == SOURCE_TAG,
        CalendarEvent.source_id == filing_id,
        CalendarEvent.event_type == event_type,
    )
    existing = session.exec(stmt).first()

    if existing:
        existing.event_date = event_date
        existing.event_title = event_title
        existing.event_type = final_type
        existing.description = description
        session.add(existing)
        logger.debug(
            "Updated calendar event %d for filing %d (%s)",
            existing.id, filing_id, event_type,
        )
        return existing

    # Also check for a _past variant (when a filing was re-opened)
    stmt_past = select(CalendarEvent).where(
        CalendarEvent.source == SOURCE_TAG,
        CalendarEvent.source_id == filing_id,
        CalendarEvent.event_type == f"{event_type}_past",
    )
    existing_past = session.exec(stmt_past).first()

    if existing_past:
        existing_past.event_date = event_date
        existing_past.event_title = event_title
        existing_past.event_type = final_type
        existing_past.description = description
        session.add(existing_past)
        logger.debug(
            "Revived past calendar event %d for filing %d (%s)",
            existing_past.id, filing_id, event_type,
        )
        return existing_past

    new_event = CalendarEvent(
        deal_id=deal_id,
        event_date=event_date,
        event_title=event_title,
        event_type=final_type,
        description=description,
        source=SOURCE_TAG,
        source_id=filing_id,
    )
    session.add(new_event)
    logger.info(
        "Created calendar event for filing %d: %s on %s",
        filing_id, event_title, event_date,
    )
    return new_event


def _delete_events(
    session: Session,
    filing_id: int,
    event_type: str,
) -> None:
    """Delete calendar events matching (filing_id, event_type)."""
    for suffix in ("", "_past"):
        stmt = select(CalendarEvent).where(
            CalendarEvent.source == SOURCE_TAG,
            CalendarEvent.source_id == filing_id,
            CalendarEvent.event_type == f"{event_type}{suffix}",
        )
        for evt in session.exec(stmt).all():
            session.delete(evt)
            logger.debug(
                "Removed stale calendar event %d (%s) for filing %d",
                evt.id, event_type, filing_id,
            )


def _phase_label(phase: str | None) -> str:
    """Human-readable short label for a phase key."""
    if not phase:
        return ""
    return phase.replace("_", " ").title()


def _outcome_label(outcome: str) -> str:
    """Human-readable outcome label."""
    return outcome.replace("_", " ").title()


def _build_deadline_description(filing: RegulatoryFiling) -> str:
    """Build a concise description for the deadline calendar event."""
    parts = [f"Authority: {filing.authority}"]
    if filing.phase:
        parts.append(f"Phase: {filing.phase.replace('_', ' ').title()}")
    if filing.case_number:
        parts.append(f"Case: {filing.case_number}")
    if filing.notes:
        parts.append(filing.notes[:120])
    return " · ".join(parts)
