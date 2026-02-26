"""Spread-related API schemas — terms, prices, fund settings, rates."""

from dataclasses import dataclass
from datetime import date

from pydantic import BaseModel


# ── Spread terms ─────────────────────────────────────────────────


class SpreadTermsCreate(BaseModel):
    """Schema for creating/updating spread terms for a deal."""

    exchange_code: str | None = None
    iso_domicile: str | None = None
    cash_terms: float | None = None
    stock_terms: float | None = None
    acquirer_ticker: str | None = None
    cvr_value: float | None = None
    collar_lower: float | None = None
    collar_lower_ratio: float | None = None
    collar_upper: float | None = None
    collar_upper_ratio: float | None = None
    dividend_target: float | None = None
    div_frequency_target: int | None = None
    next_div_date_target: date | None = None
    dividend_acquirer: float | None = None
    div_frequency_acq: int | None = None
    next_div_date_acq: date | None = None
    borrow_cost_ann: float = 0.0
    scaling: float = 100.0
    price_override_target: float | None = None
    price_override_acquirer: float | None = None


class SpreadTermsResponse(BaseModel):
    """Schema for spread terms in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    exchange_code: str | None
    iso_domicile: str | None
    cash_terms: float | None
    stock_terms: float | None
    acquirer_ticker: str | None
    cvr_value: float | None
    collar_lower: float | None
    collar_lower_ratio: float | None
    collar_upper: float | None
    collar_upper_ratio: float | None
    dividend_target: float | None
    div_frequency_target: int | None
    next_div_date_target: date | None
    dividend_acquirer: float | None
    div_frequency_acq: int | None
    next_div_date_acq: date | None
    borrow_cost_ann: float
    scaling: float
    price_override_target: float | None
    price_override_acquirer: float | None


# ── Deal prices ──────────────────────────────────────────────────


class DealPriceCreate(BaseModel):
    """Schema for submitting prices for a deal."""

    target_price: float | None = None
    acquirer_price: float | None = None
    source: str = "manual"
    price_date: date | None = None  # defaults to today if omitted


class DealPriceResponse(BaseModel):
    """Schema for a price entry in API responses."""

    model_config = {"from_attributes": True}

    id: int
    deal_id: int
    price_date: date
    target_price: float | None
    acquirer_price: float | None
    source: str


# ── Fund settings ────────────────────────────────────────────────


class FundSettingsUpdate(BaseModel):
    """Schema for updating fund settings."""

    fund_size: float = 0.0
    risk_per_deal: float = 0.0
    base_currency: str = "EUR"


class FundSettingsResponse(BaseModel):
    """Schema for fund settings in API responses."""

    model_config = {"from_attributes": True}

    id: int
    fund_size: float
    risk_per_deal: float
    base_currency: str


# ── Fund rates ───────────────────────────────────────────────────


class FundRateCreate(BaseModel):
    """Schema for creating/updating a fund rate."""

    rate_type: str
    region_code: str
    label: str = ""
    value: float


class FundRateResponse(BaseModel):
    """Schema for a fund rate in API responses."""

    model_config = {"from_attributes": True}

    id: int
    rate_type: str
    region_code: str
    label: str
    value: float


# ── Spread computation result ────────────────────────────────────


@dataclass(frozen=True)
class CarryComponents:
    """Breakdown of carry costs and income in a spread calculation."""

    funding_cost: float
    borrow_cost: float
    div_target_net: float
    div_acq_net: float


@dataclass(frozen=True)
class SpreadResult:
    """Complete output of a spread computation for a single deal.

    All percentage values are expressed as percentages (e.g. 4.76 = 4.76%).
    """

    deal_value: float
    gross_spread: float
    gross_pct: float
    ann_gross: float | None
    net_spread: float
    net_pct: float
    ann_net: float | None
    downside: float | None
    down_pct: float | None
    impl_prob: float | None
    days: int | None
    fx_rate: float
    risk_eur: float
    max_shares: int
    scaled_shares: int
    gain_eur: float
    carry: CarryComponents


class SpreadRowResponse(BaseModel):
    """A single row in the spreads overview table."""

    deal_id: int
    target_ticker: str | None
    deal_type: str
    acquirer_ticker: str | None
    status: str | None
    region: str | None
    deal_currency: str | None
    announcement_date: date | None
    expected_close_date: date | None
    spread_on_break: float | None
    target_px: float | None
    acquirer_px: float | None
    px_date: date | None
    using_override_target: bool = False
    using_override_acquirer: bool = False
    scaling: float
    risk_flag: str | None = None

    # All computed fields from SpreadResult
    deal_value: float | None = None
    gross_spread: float | None = None
    gross_pct: float | None = None
    ann_gross: float | None = None
    net_spread: float | None = None
    net_pct: float | None = None
    ann_net: float | None = None
    downside: float | None = None
    down_pct: float | None = None
    impl_prob: float | None = None
    days: int | None = None
    fx_rate: float | None = None
    risk_eur: float | None = None
    max_shares: int | None = None
    scaled_shares: int | None = None
    gain_eur: float | None = None
    carry_funding_cost: float | None = None
    carry_borrow_cost: float | None = None
    carry_div_target_net: float | None = None
    carry_div_acq_net: float | None = None


class SpreadsTotalsResponse(BaseModel):
    """Portfolio-level totals for the spreads overview."""

    gain_eur: float
    risk_eur: float
    count: int
    avg_gross_pct: float | None
    avg_ann_gross: float | None
    avg_net_pct: float | None
    avg_ann_net: float | None
    avg_impl_prob: float | None
    avg_days: float | None


class SpreadsOverviewResponse(BaseModel):
    """Full spreads overview — rows + totals + deals without terms."""

    spreads: list[SpreadRowResponse]
    totals: SpreadsTotalsResponse
    deals_without_terms: list["DealWithoutTermsResponse"]


class DealWithoutTermsResponse(BaseModel):
    """A deal that has no spread terms configured yet."""

    id: int
    target_ticker: str | None
    target_company: str


class SpreadsDebugRow(BaseModel):
    """Debug view of a single deal+terms join."""

    deal_id: int
    target_ticker: str | None
    status: str | None
    region: str | None
    deal_currency: str | None
    spread_on_break: float | None
    announcement_date: str | None
    expected_close_date: str | None
    deal_type: str | None
    terms_id: int
    cash_terms: float | None
    stock_terms: float | None
    override_target: float | None
    override_acquirer: float | None


class SpreadsDebugResponse(BaseModel):
    """Response from the spreads debug endpoint."""

    deals: list[SpreadsDebugRow]
    count: int


@dataclass(frozen=True)
class FundConfig:
    """Fund-level settings used in spread calculations."""

    fund_size: float = 0.0
    risk_per_deal: float = 0.0
    base_currency: str = "EUR"


# ── Sparkline + Movers ───────────────────────────────────────────


class SparklinePointResponse(BaseModel):
    """A single ann_gross data point for a deal's sparkline."""

    price_date: date
    ann_gross: float | None


class MoverRowResponse(BaseModel):
    """A deal's ann_gross change over 1d/1w/1m periods."""

    deal_id: int
    target_ticker: str | None
    status: str | None
    current_ann_gross: float | None
    delta_1d: float | None
    delta_1w: float | None
    delta_1m: float | None
    px_date: date | None
