"""SQLModel models — all database tables.

Import all models here so SQLModel.metadata.create_all() discovers them.
"""

from app.models.deal import Deal
from app.models.research_item import ResearchItem
from app.models.calendar_event import CalendarEvent
from app.models.deal_analysis import DealAnalysis
from app.models.custom_prompt import CustomPrompt
from app.models.regulatory_filing import RegulatoryFiling
from app.models.spread_terms import SpreadTerms
from app.models.deal_price import DealPrice
from app.models.fund_settings import FundSettings
from app.models.fund_rate import FundRate

__all__ = [
    "Deal",
    "ResearchItem",
    "CalendarEvent",
    "DealAnalysis",
    "CustomPrompt",
    "RegulatoryFiling",
    "SpreadTerms",
    "DealPrice",
    "FundSettings",
    "FundRate",
]
