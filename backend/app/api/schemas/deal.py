"""Deal API schemas — request/response models."""

from datetime import date, datetime

from pydantic import BaseModel


# ── Request schemas ──────────────────────────────────────────────


class DealCreate(BaseModel):
    """Schema for creating a new deal."""

    target_ticker: str | None = None
    target_cik: str | None = None
    target_company: str
    acquirer_ticker: str | None = None
    acquirer_cik: str | None = None
    acquirer_company: str | None = None
    deal_price: float | None = None
    deal_currency: str = "USD"
    cash_per_share: float | None = None
    exchange_ratio: float | None = None
    deal_type: str = "cash"
    cvr: str = "No"
    spread_on_break: float | None = None
    announcement_date: date | None = None
    expected_close_date: date | None = None
    status: str = "active"
    region: str = "NA"
    risk_flag: str | None = None
    investment_thesis: str | None = None
    notes: str | None = None


class DealUpdate(BaseModel):
    """Schema for updating a deal. All fields optional (partial update)."""

    target_ticker: str | None = None
    target_cik: str | None = None
    target_company: str | None = None
    acquirer_ticker: str | None = None
    acquirer_cik: str | None = None
    acquirer_company: str | None = None
    deal_price: float | None = None
    deal_currency: str | None = None
    cash_per_share: float | None = None
    exchange_ratio: float | None = None
    deal_type: str | None = None
    cvr: str | None = None
    spread_on_break: float | None = None
    announcement_date: date | None = None
    expected_close_date: date | None = None
    status: str | None = None
    region: str | None = None
    risk_flag: str | None = None
    investment_thesis: str | None = None
    notes: str | None = None


# ── Response schemas ─────────────────────────────────────────────


class DealResponse(BaseModel):
    """Schema for a deal returned in API responses."""

    model_config = {"from_attributes": True}

    id: int
    target_ticker: str | None
    target_cik: str | None
    target_company: str
    acquirer_ticker: str | None
    acquirer_cik: str | None
    acquirer_company: str | None
    deal_price: float | None
    deal_currency: str
    cash_per_share: float | None
    exchange_ratio: float | None
    deal_type: str
    cvr: str
    spread_on_break: float | None
    announcement_date: date | None
    expected_close_date: date | None
    status: str
    region: str
    risk_flag: str | None
    investment_thesis: str | None
    notes: str | None
    target_last_price: float | None
    acquirer_last_price: float | None
    last_sec_fetch: datetime | None
    created_at: datetime | None
    updated_at: datetime | None


class DealListResponse(BaseModel):
    """Paginated list of deals."""

    items: list[DealResponse]
    total: int
