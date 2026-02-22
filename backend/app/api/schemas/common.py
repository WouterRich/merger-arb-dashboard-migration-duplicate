"""Schemas for research items, calendar events, regulatory filings,
deal analysis, and custom prompts."""

from datetime import date, datetime

from pydantic import BaseModel


# ── Research items ───────────────────────────────────────────────


class ResearchItemCreate(BaseModel):
    """Schema for adding a research item to a deal."""

    title: str
    research_type: str
    url: str | None = None
    text_content: str | None = None
    filing_type: str | None = None
    filing_description: str | None = None
    accession_number: str | None = None
    date_published: date | None = None
    source_name: str | None = None


class ResearchItemUpdate(BaseModel):
    """Schema for updating a research item."""

    title: str | None = None
    research_type: str | None = None
    url: str | None = None
    text_content: str | None = None
    filing_type: str | None = None
    filing_description: str | None = None
    date_published: date | None = None
    source_name: str | None = None


class ResearchItemResponse(BaseModel):
    """Schema for a research item in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    title: str
    research_type: str
    url: str | None
    text_content: str | None
    filing_type: str | None
    filing_description: str | None
    accession_number: str | None
    date_published: date | None
    source_name: str | None
    file_path: str | None
    file_type: str | None
    file_size: int | None
    date_added: datetime | None


# ── Calendar events ──────────────────────────────────────────────


class CalendarEventCreate(BaseModel):
    """Schema for creating a calendar event."""

    deal_id: int
    event_date: date
    event_title: str
    event_type: str | None = None
    description: str | None = None
    source: str | None = None
    source_id: int | None = None


class CalendarEventUpdate(BaseModel):
    """Schema for updating a calendar event."""

    event_date: date | None = None
    event_title: str | None = None
    event_type: str | None = None
    description: str | None = None


class CalendarEventResponse(BaseModel):
    """Schema for a calendar event in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    event_date: date
    event_title: str
    event_type: str | None
    description: str | None
    source: str | None
    source_id: int | None
    created_at: datetime | None

    # Enriched fields (from joined deal data)
    target_ticker: str | None = None
    target_company: str | None = None


# ── Regulatory filings ───────────────────────────────────────────


class RegulatoryFilingCreate(BaseModel):
    """Schema for creating a regulatory filing.

    The backend auto-computes ``statutory_deadline`` from
    ``(authority, phase, phase_start_date)`` unless the user provides
    an explicit ``deadline_override``.
    """

    deal_id: int
    authority: str
    phase: str | None = None
    filing_date: date | None = None
    phase_start_date: date | None = None
    deadline_override: date | None = None
    case_number: str | None = None
    case_url: str | None = None
    decision_date: date | None = None
    notes: str | None = None


class RegulatoryFilingUpdate(BaseModel):
    """Schema for updating a regulatory filing.

    When ``phase`` changes, the backend snapshots the previous phase
    into ``phase_history`` and recomputes the deadline.
    """

    phase: str | None = None
    phase_start_date: date | None = None
    deadline_override: date | None = None
    case_number: str | None = None
    case_url: str | None = None
    decision_date: date | None = None
    notes: str | None = None


class PhaseHistoryEntry(BaseModel):
    """One entry in the phase history log."""

    phase: str
    start_date: str | None
    end_date: str | None
    deadline: str | None
    outcome: str | None


class RegulatoryFilingResponse(BaseModel):
    """Schema for a regulatory filing in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    jurisdiction: str
    authority: str
    case_number: str | None
    case_url: str | None
    filing_date: date | None
    phase: str | None
    phase_start_date: date | None
    statutory_deadline: date | None
    deadline_is_manual: bool
    status: str
    decision_date: date | None
    outcome: str
    notes: str | None
    phase_history: str | None
    last_updated: datetime | None

    # Enriched fields
    target_ticker: str | None = None
    target_company: str | None = None


# ── Jurisdiction presets ────────────────────────────────────────


class PhasePresetResponse(BaseModel):
    """A phase within a jurisdiction preset."""

    key: str
    label: str
    days: int | None
    working_days: bool
    terminal: bool


class JurisdictionPresetResponse(BaseModel):
    """A jurisdiction preset for the frontend dropdown."""

    authority: str
    jurisdiction: str
    description: str
    phases: list[PhasePresetResponse]


# ── Deal analysis ────────────────────────────────────────────────


class DealAnalysisResponse(BaseModel):
    """Schema for deal analysis in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    analysis_text: str | None
    analysis_file_path: str | None
    generated_date: datetime | None


# ── Custom prompts ───────────────────────────────────────────────


class CustomPromptUpdate(BaseModel):
    """Schema for updating a custom prompt."""

    prompt_name: str | None = None
    prompt_text: str | None = None


class CustomPromptResponse(BaseModel):
    """Schema for a custom prompt in API responses."""

    model_config = {"from_attributes": True}

    id: int
    prompt_key: str
    prompt_name: str
    prompt_text: str
    last_updated: datetime | None
