"""FundSettings model — single-row fund configuration."""

from sqlmodel import Field, SQLModel


class FundSettings(SQLModel, table=True):
    """Global fund configuration. Always a single row with id=1.

    Contains fund size, risk budget per deal, and base currency
    for position sizing and P&L conversion.
    """

    __tablename__ = "fund_settings"

    id: int | None = Field(default=None, primary_key=True)
    fund_size: float = Field(default=0.0)
    risk_per_deal: float = Field(default=0.0)
    base_currency: str = Field(default="EUR", max_length=10)
