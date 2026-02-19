"""SpreadTerms model — spread-specific parameters for a deal (one-to-one)."""

from datetime import date

from sqlmodel import Field, Relationship, SQLModel


class SpreadTerms(SQLModel, table=True):
    """Spread calculation parameters for a deal.

    One row per deal (unique on deal_id). Contains exchange/domicile codes,
    deal terms, collar parameters, dividend info, borrow costs, scaling,
    and optional price overrides for hypothetical analysis.
    """

    __tablename__ = "spread_terms"

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", unique=True, nullable=False)

    # ── Exchange & domicile codes ────────────────────────────────
    exchange_code: str | None = Field(default=None, max_length=10)
    iso_domicile: str | None = Field(default=None, max_length=10)

    # ── Deal terms (synced from deals table) ─────────────────────
    cash_terms: float | None = Field(default=None)
    stock_terms: float | None = Field(default=None)
    acquirer_ticker: str | None = Field(default=None, max_length=50)

    # ── Contingent value right ───────────────────────────────────
    cvr_value: float | None = Field(default=None)

    # ── Collar parameters ────────────────────────────────────────
    collar_lower: float | None = Field(default=None)
    collar_lower_ratio: float | None = Field(default=None)
    collar_upper: float | None = Field(default=None)
    collar_upper_ratio: float | None = Field(default=None)

    # ── Target dividends ─────────────────────────────────────────
    dividend_target: float | None = Field(default=None)
    div_frequency_target: int | None = Field(default=None)
    next_div_date_target: date | None = Field(default=None)

    # ── Acquirer dividends ───────────────────────────────────────
    dividend_acquirer: float | None = Field(default=None)
    div_frequency_acq: int | None = Field(default=None)
    next_div_date_acq: date | None = Field(default=None)

    # ── Costs & sizing ───────────────────────────────────────────
    borrow_cost_ann: float = Field(default=0.0)
    scaling: float = Field(default=100.0)

    # ── Price overrides (for hypothetical analysis) ──────────────
    price_override_target: float | None = Field(default=None)
    price_override_acquirer: float | None = Field(default=None)

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="spread_terms")
