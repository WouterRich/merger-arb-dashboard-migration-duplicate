"""Regulatory filings API — CRUD with auto-deadline computation and calendar sync.

Key behaviours:
- On **create**: auto-computes deadline from (authority, phase, phase_start_date),
  populates jurisdiction from the preset, sets initial phase history, syncs calendar.
- On **update**: if phase changes, snapshots old phase into history, recomputes
  deadline, re-syncs calendar.  If only metadata changes (case_number, notes, …),
  no recomputation.
- On **delete**: removes all linked calendar events.
- **GET /jurisdictions**: returns preset list so the frontend does not hardcode
  jurisdiction data.
"""

import json
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    JurisdictionPresetResponse,
    PhaseHistoryEntry,
    PhasePresetResponse,
    RegulatoryFilingCreate,
    RegulatoryFilingResponse,
    RegulatoryFilingUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError, ValidationError
from app.core.logging import logger
from app.models.deal import Deal
from app.models.regulatory_filing import RegulatoryFiling
from app.utils.deadline_calc import (
    compute_deadline,
    derive_outcome,
    derive_status,
    get_all_presets,
    get_preset,
    is_terminal_phase,
)
from app.utils.regulatory_sync import delete_filing_events, sync_filing_to_calendar

router = APIRouter(prefix="/regulatory", tags=["regulatory"])


# ── Jurisdiction presets ────────────────────────────────────────────


@router.get(
    "/jurisdictions",
    response_model=list[JurisdictionPresetResponse],
)
def list_jurisdictions() -> list[JurisdictionPresetResponse]:
    """Return all jurisdiction presets for the frontend."""
    return [
        JurisdictionPresetResponse(
            authority=p.authority,
            jurisdiction=p.jurisdiction,
            description=p.description,
            phases=[
                PhasePresetResponse(
                    key=ph.key,
                    label=ph.label,
                    days=ph.days,
                    working_days=ph.working_days,
                    terminal=ph.terminal,
                )
                for ph in p.phases
            ],
        )
        for p in get_all_presets()
    ]


# ── List filings ───────────────────────────────────────────────────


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


# ── Create filing ──────────────────────────────────────────────────


@router.post("", response_model=RegulatoryFilingResponse, status_code=201)
def create_regulatory_filing(
    payload: RegulatoryFilingCreate,
    session: Session = Depends(get_session),
) -> RegulatoryFilingResponse:
    """Create a regulatory filing with auto-computed deadline and calendar sync."""
    deal = session.get(Deal, payload.deal_id)
    if not deal:
        raise NotFoundError("Deal", payload.deal_id)

    # Resolve jurisdiction from authority preset
    preset = get_preset(payload.authority)
    if not preset:
        raise ValidationError(f"Unknown authority: {payload.authority}")

    jurisdiction = preset.jurisdiction
    phase = payload.phase or preset.phases[0].key

    # Determine start date: explicit > filing_date > today
    start = payload.phase_start_date or payload.filing_date or date.today()

    # Compute deadline
    if payload.deadline_override:
        deadline = payload.deadline_override
        manual = True
    else:
        deadline = compute_deadline(payload.authority, phase, start)
        manual = False

    # Derive status and outcome from phase
    status = derive_status(payload.authority, phase)
    outcome = derive_outcome(payload.authority, phase)

    # Set decision_date from payload if terminal
    decision_date = payload.decision_date
    if is_terminal_phase(payload.authority, phase) and not decision_date:
        decision_date = date.today()

    # Build initial phase history
    history_entry = PhaseHistoryEntry(
        phase=phase,
        start_date=start.isoformat(),
        end_date=None,
        deadline=deadline.isoformat() if deadline else None,
        outcome=None,
    )
    phase_history_json = json.dumps([history_entry.model_dump()])

    filing = RegulatoryFiling(
        deal_id=payload.deal_id,
        jurisdiction=jurisdiction,
        authority=payload.authority,
        phase=phase,
        filing_date=payload.filing_date,
        phase_start_date=start,
        statutory_deadline=deadline,
        deadline_is_manual=manual,
        status=status,
        outcome=outcome,
        decision_date=decision_date,
        case_number=payload.case_number,
        case_url=payload.case_url,
        notes=payload.notes,
        phase_history=phase_history_json,
    )
    session.add(filing)
    session.flush()  # Get the filing.id before calendar sync

    # Calendar sync
    sync_filing_to_calendar(session, filing, deal)

    session.commit()
    session.refresh(filing)

    logger.info(
        "Created regulatory filing %d for deal %d: %s %s (deadline=%s)",
        filing.id, payload.deal_id, filing.authority, phase,
        deadline,
    )

    resp = RegulatoryFilingResponse.model_validate(filing)
    resp.target_ticker = deal.target_ticker
    resp.target_company = deal.target_company
    return resp


# ── Update filing ──────────────────────────────────────────────────


@router.patch("/{filing_id}", response_model=RegulatoryFilingResponse)
def update_regulatory_filing(
    filing_id: int,
    payload: RegulatoryFilingUpdate,
    session: Session = Depends(get_session),
) -> RegulatoryFilingResponse:
    """Update a regulatory filing.  Phase changes trigger history snapshot."""
    filing = session.get(RegulatoryFiling, filing_id)
    if not filing:
        raise NotFoundError("RegulatoryFiling", filing_id)

    deal = session.get(Deal, filing.deal_id)
    if not deal:
        raise NotFoundError("Deal", filing.deal_id)

    data = payload.model_dump(exclude_unset=True)
    phase_changed = "phase" in data and data["phase"] != filing.phase

    if phase_changed:
        _transition_phase(filing, data, payload)
    else:
        _apply_metadata_update(filing, data)

    session.add(filing)
    session.flush()

    # Re-sync calendar
    sync_filing_to_calendar(session, filing, deal)

    session.commit()
    session.refresh(filing)

    logger.info(
        "Updated regulatory filing %d: phase=%s status=%s deadline=%s",
        filing_id, filing.phase, filing.status, filing.statutory_deadline,
    )

    resp = RegulatoryFilingResponse.model_validate(filing)
    resp.target_ticker = deal.target_ticker
    resp.target_company = deal.target_company
    return resp


# ── Delete filing ──────────────────────────────────────────────────


@router.delete("/{filing_id}", status_code=204)
def delete_regulatory_filing(
    filing_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a regulatory filing and its linked calendar events."""
    filing = session.get(RegulatoryFiling, filing_id)
    if not filing:
        raise NotFoundError("RegulatoryFiling", filing_id)

    delete_filing_events(session, filing_id)
    session.delete(filing)
    session.commit()
    logger.info("Deleted regulatory filing %d", filing_id)


# ── Private helpers ─────────────────────────────────────────────────


def _transition_phase(
    filing: RegulatoryFiling,
    data: dict,
    payload: RegulatoryFilingUpdate,
) -> None:
    """Handle a phase transition: snapshot history, recompute deadline."""
    new_phase = data["phase"]
    today = date.today()

    # ── Snapshot current phase into history ──────────────────
    history: list[dict] = []
    if filing.phase_history:
        try:
            history = json.loads(filing.phase_history)
        except json.JSONDecodeError:
            history = []

    # Close out the last entry
    if history:
        history[-1]["end_date"] = today.isoformat()
        history[-1]["outcome"] = derive_outcome(filing.authority, filing.phase or "")

    # ── Apply new phase ─────────────────────────────────────
    new_start = payload.phase_start_date or today

    if payload.deadline_override:
        new_deadline = payload.deadline_override
        filing.deadline_is_manual = True
    else:
        new_deadline = compute_deadline(filing.authority, new_phase, new_start)
        filing.deadline_is_manual = False

    # Add new phase entry to history
    history.append(
        PhaseHistoryEntry(
            phase=new_phase,
            start_date=new_start.isoformat(),
            end_date=None,
            deadline=new_deadline.isoformat() if new_deadline else None,
            outcome=None,
        ).model_dump()
    )

    filing.phase = new_phase
    filing.phase_start_date = new_start
    filing.statutory_deadline = new_deadline
    filing.status = derive_status(filing.authority, new_phase)
    filing.outcome = derive_outcome(filing.authority, new_phase)
    filing.phase_history = json.dumps(history)

    # Auto-set decision_date on terminal phases
    if is_terminal_phase(filing.authority, new_phase) and not filing.decision_date:
        filing.decision_date = payload.decision_date or today

    # Apply optional metadata from the same payload
    if payload.case_number is not None:
        filing.case_number = payload.case_number
    if payload.case_url is not None:
        filing.case_url = payload.case_url
    if payload.decision_date is not None:
        filing.decision_date = payload.decision_date
    if payload.notes is not None:
        filing.notes = payload.notes


def _apply_metadata_update(filing: RegulatoryFiling, data: dict) -> None:
    """Apply a non-phase-changing update (metadata only)."""
    for field in ("case_number", "case_url", "decision_date", "notes"):
        if field in data:
            setattr(filing, field, data[field])

    # Allow manual deadline override without phase change
    if "deadline_override" in data:
        override = data["deadline_override"]
        if override:
            filing.statutory_deadline = override
            filing.deadline_is_manual = True
        else:
            # Clear override → recompute
            if filing.phase and filing.phase_start_date:
                filing.statutory_deadline = compute_deadline(
                    filing.authority, filing.phase, filing.phase_start_date,
                )
                filing.deadline_is_manual = False

    if "phase_start_date" in data and data["phase_start_date"] and not filing.deadline_is_manual:
        filing.phase_start_date = data["phase_start_date"]
        if filing.phase:
            filing.statutory_deadline = compute_deadline(
                filing.authority, filing.phase, filing.phase_start_date,
            )
