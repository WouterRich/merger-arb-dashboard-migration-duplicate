"""CalendarEvent model — date-anchored events for deal timelines."""

from datetime import date, datetime

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class CalendarEvent(SQLModel, table=True):
    """A date-anchored event in the deal timeline (deadlines, hearings, votes)."""

    __tablename__ = "calendar_events"
    __table_args__ = (sa.Index("idx_calendar_deal_id", "deal_id"),)

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", nullable=False)

    event_date: date
    event_title: str = Field(max_length=200)
    event_type: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, sa_type=sa.Text)

    # ── Source tracking (for regulatory calendar sync) ───────────
    source: str | None = Field(default=None, max_length=50)
    source_id: int | None = Field(default=None)

    created_at: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "created_at", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="calendar_events")
