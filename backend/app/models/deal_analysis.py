"""DealAnalysis model — AI-generated analysis per deal (one-to-one)."""

from datetime import datetime

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class DealAnalysis(SQLModel, table=True):
    """AI-generated analysis text for a deal. One row per deal (unique)."""

    __tablename__ = "deal_analysis"

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", unique=True, nullable=False)

    analysis_text: str | None = Field(default=None, sa_type=sa.Text)
    analysis_file_path: str | None = Field(default=None, max_length=500)

    generated_date: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "generated_date", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="analysis")
