"""ResearchItem model — documents and filings attached to a deal."""

from datetime import date, datetime

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class ResearchItem(SQLModel, table=True):
    """A research document, SEC filing, or news article linked to a deal."""

    __tablename__ = "research_items"
    __table_args__ = (
        sa.Index("idx_research_deal_id", "deal_id"),
        sa.Index("idx_research_type", "research_type"),
    )

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", nullable=False)

    title: str = Field(max_length=500)
    research_type: str = Field(max_length=50)
    url: str | None = Field(default=None, sa_type=sa.Text)
    text_content: str | None = Field(default=None, sa_type=sa.Text)
    filing_type: str | None = Field(default=None, max_length=20)
    filing_description: str | None = Field(default=None, max_length=500)
    accession_number: str | None = Field(default=None, max_length=30)
    date_published: date | None = Field(default=None)
    source_name: str | None = Field(default=None, max_length=200)

    # ── File upload fields ───────────────────────────────────────
    file_path: str | None = Field(default=None, max_length=500)
    file_type: str | None = Field(default=None, max_length=50)
    file_size: int | None = Field(default=None)

    date_added: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "date_added", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="research_items")
