"""DealPrice model — daily price history for deals."""

from datetime import date

import sqlalchemy as sa
from sqlmodel import Field, Relationship, SQLModel


class DealPrice(SQLModel, table=True):
    """Daily price snapshot for a deal.

    One row per deal per date. Prices can come from manual entry,
    Bloomberg feed, or internal systems (tracked via source field).
    Indexed on (deal_id, price_date DESC) for fast latest-price lookups.
    """

    __tablename__ = "deal_prices"
    __table_args__ = (
        sa.Index("idx_deal_prices_lookup", "deal_id", sa.text("price_date DESC")),
    )

    id: int | None = Field(default=None, primary_key=True)
    deal_id: int = Field(foreign_key="deals.id", nullable=False)
    price_date: date = Field(nullable=False)
    target_price: float | None = Field(default=None)
    acquirer_price: float | None = Field(default=None)
    source: str = Field(default="manual", max_length=20)

    # ── Relationship ─────────────────────────────────────────────
    deal: "Deal" = Relationship(back_populates="prices")
