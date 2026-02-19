"""FundRate model — flexible rate configuration (funding, WHT, FX)."""

from sqlmodel import Field, SQLModel


class FundRate(SQLModel, table=True):
    """A rate entry used in spread calculations.

    Rate types:
        - "funding": annual funding rate, keyed by currency code (USD, EUR, GBP)
        - "withholding_tax": dividend WHT rate, keyed by ISO country code (US, NL, GB)
        - "fx": FX rate to base currency, keyed by currency code
    """

    __tablename__ = "fund_rates"

    id: int | None = Field(default=None, primary_key=True)
    rate_type: str = Field(max_length=30, nullable=False)
    region_code: str = Field(max_length=10, nullable=False)
    label: str = Field(default="", max_length=100)
    value: float = Field(nullable=False)
