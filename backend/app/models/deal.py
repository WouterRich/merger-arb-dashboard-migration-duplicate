"""Deal model — the master record for each M&A transaction."""

from datetime import date, datetime
from typing import Optional  # Required for SQLModel Relationship forward references

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class Deal(SQLModel, table=True):
    """Master deal record representing a single M&A transaction.

    Serves as the parent entity for research items, calendar events,
    analysis, regulatory filings, spread terms, and price history.
    """

    __tablename__ = "deals"

    id: int | None = Field(default=None, primary_key=True)

    # ── Target identification ────────────────────────────────────
    target_ticker: str | None = Field(default=None, max_length=30)
    target_cik: str | None = Field(default=None, max_length=20)
    target_company: str = Field(max_length=200)

    # ── Acquirer identification ──────────────────────────────────
    acquirer_ticker: str | None = Field(default=None, max_length=30)
    acquirer_cik: str | None = Field(default=None, max_length=20)
    acquirer_company: str | None = Field(default=None, max_length=200)

    # ── Deal terms ───────────────────────────────────────────────
    deal_price: float | None = Field(default=None)
    deal_currency: str = Field(default="USD", max_length=10)
    cash_per_share: float | None = Field(default=None)
    exchange_ratio: float | None = Field(default=None)
    deal_type: str = Field(default="cash", max_length=50)
    cvr: str = Field(default="No", max_length=10)
    spread_on_break: float | None = Field(default=None)

    # ── Dates & status ───────────────────────────────────────────
    announcement_date: date | None = Field(default=None)
    expected_close_date: date | None = Field(default=None)
    status: str = Field(default="active", max_length=50)
    region: str = Field(default="NA", max_length=20)
    risk_flag: str | None = Field(default=None, max_length=10)

    # ── Narrative fields (TEXT type for unbounded content) ────────
    investment_thesis: str | None = Field(
        default=None,
        sa_type=sa.Text,
    )
    notes: str | None = Field(
        default=None,
        sa_type=sa.Text,
    )

    # ── Market data cache ────────────────────────────────────────
    target_last_price: float | None = Field(default=None)
    acquirer_last_price: float | None = Field(default=None)

    # ── SEC fetch tracking ───────────────────────────────────────
    last_sec_fetch: datetime | None = Field(default=None)

    # ── Timestamps ───────────────────────────────────────────────
    created_at: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "created_at", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "updated_at",
            sa.DateTime,
            server_default=sa.func.now(),
            onupdate=sa.func.now(),
            nullable=False,
        ),
    )

    # ── Relationships ────────────────────────────────────────────
    research_items: list["ResearchItem"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    calendar_events: list["CalendarEvent"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    analysis: Optional["DealAnalysis"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "uselist": False},
    )
    regulatory_filings: list["RegulatoryFiling"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    spread_terms: Optional["SpreadTerms"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan", "uselist": False},
    )
    prices: list["DealPrice"] = Relationship(
        back_populates="deal",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
