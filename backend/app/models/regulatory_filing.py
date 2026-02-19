"""RegulatoryFiling model — antitrust/regulatory review tracking per jurisdiction."""

from datetime import date, datetime

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class RegulatoryFiling(SQLModel, table=True):
    """Tracks a regulatory review for a deal in a specific jurisdiction.

    Each deal may have multiple filings (e.g. DOJ, EC, CMA).
    Phase history is stored as JSON text for simplicity.
    """

    __tablename__ = "regulatory_filings"
    __table_args__ = (sa.Index("idx_regulatory_deal_id", "deal_id"),)

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", nullable=False)

    jurisdiction: str = Field(max_length=100, nullable=False)
    authority: str = Field(max_length=50, nullable=False)

    case_number: str | None = Field(default=None, max_length=100)
    case_url: str | None = Field(default=None, sa_type=sa.Text)

    filing_date: date | None = Field(default=None)
    phase: str | None = Field(default=None, max_length=50)
    phase_start_date: date | None = Field(default=None)
    statutory_deadline: date | None = Field(default=None)
    deadline_is_manual: bool = Field(default=False)

    status: str = Field(default="pre_filing", max_length=50)
    decision_date: date | None = Field(default=None)
    outcome: str = Field(default="pending", max_length=50)

    notes: str | None = Field(default=None, sa_type=sa.Text)
    phase_history: str | None = Field(default=None, sa_type=sa.Text)

    last_updated: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "last_updated", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="regulatory_filings")
